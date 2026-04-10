#!/usr/bin/env node

import os from 'node:os'
import net from 'node:net'
import http from 'node:http'

function getLocalIps() {
  const interfaces = os.networkInterfaces()
  const ips = []

  for (const infos of Object.values(interfaces)) {
    for (const info of infos ?? []) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address)
      }
    }
  }

  return ips
}

function probeHttp(url) {
  return new Promise((resolve) => {
    const request = http.get(url, (response) => {
      response.resume()
      resolve({ ok: true, status: response.statusCode ?? 0 })
    })

    request.on('error', (error) => {
      resolve({ ok: false, error: error.message })
    })

    request.setTimeout(1500, () => {
      request.destroy(new Error('timeout'))
    })
  })
}

function probePort(host, port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port })

    socket.on('connect', () => {
      socket.end()
      resolve(true)
    })

    socket.on('error', () => resolve(false))
    socket.setTimeout(1500, () => {
      socket.destroy()
      resolve(false)
    })
  })
}

async function main() {
  const localIps = getLocalIps()
  const backend = await probeHttp('http://127.0.0.1:3000/health')
  const frontend = await probeHttp('http://127.0.0.1:5173/')
  const backendPort = await probePort('127.0.0.1', 3000)
  const frontendPort = await probePort('127.0.0.1', 5173)

  console.log('网络诊断结果')
  console.log(`- 本机 IPv4: ${localIps.length > 0 ? localIps.join(', ') : '未检测到'}`)
  console.log(`- 后端端口 3000: ${backendPort ? '可连接' : '不可连接'}`)
  console.log(`- 前端端口 5173: ${frontendPort ? '可连接' : '不可连接'}`)
  console.log(`- 后端健康检查: ${backend.ok ? `正常 (${backend.status})` : `失败 (${backend.error})`}`)
  console.log(`- 前端首页检查: ${frontend.ok ? `正常 (${frontend.status})` : `失败 (${frontend.error})`}`)

  if (localIps.length > 0) {
    console.log('- 局域网访问建议:')
    for (const ip of localIps) {
      console.log(`  前端: http://${ip}:5173`)
      console.log(`  后端: http://${ip}:3000`)
    }
  }

  const ok = backend.ok && frontend.ok && backendPort && frontendPort
  process.exitCode = ok ? 0 : 1
}

await main()
