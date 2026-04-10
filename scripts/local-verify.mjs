#!/usr/bin/env node

import os from 'node:os'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const FRONTEND_API_FILE = path.join(ROOT_DIR, 'frontend', 'src', 'utils', 'api.ts')
const BACKEND_LOG = path.join(ROOT_DIR, 'logs', 'backend.log')

function requestJson(url, options = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request(url, options, (response) => {
      let data = ''
      response.setEncoding('utf8')
      response.on('data', (chunk) => {
        data += chunk
      })
      response.on('end', () => {
        const contentType = String(response.headers['content-type'] ?? '')
        let body = data.length > 0 ? data : null

        if (data.length > 0 && contentType.includes('application/json')) {
          body = JSON.parse(data)
        }

        resolve({
          status: response.statusCode ?? 0,
          body,
          contentType
        })
      })
    })

    request.on('error', reject)
    request.setTimeout(3000, () => {
      request.destroy(new Error('timeout'))
    })

    if (options.body) {
      request.write(options.body)
    }

    request.end()
  })
}

async function postJson(url, payload) {
  const body = payload === undefined ? undefined : JSON.stringify(payload)
  return requestJson(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
    },
    body
  })
}

function printResult(name, passed, detail) {
  console.log(`${passed ? '✅' : '❌'} ${name}${detail ? ` - ${detail}` : ''}`)
}

async function verifyFilesystemApi() {
  const home = os.homedir()
  const tests = []

  const emptyBody = await postJson('http://127.0.0.1:3000/api/filesystem/browse', undefined)
  tests.push(['空请求体返回 home', emptyBody.status === 200 && emptyBody.body?.currentPath === home, String(emptyBody.body?.currentPath ?? emptyBody.status)])

  const emptyObject = await postJson('http://127.0.0.1:3000/api/filesystem/browse', {})
  tests.push(['空对象返回 home', emptyObject.status === 200 && emptyObject.body?.currentPath === home, String(emptyObject.body?.currentPath ?? emptyObject.status)])

  const emptyPath = await postJson('http://127.0.0.1:3000/api/filesystem/browse', { path: '' })
  tests.push(['空字符串 path 回退 home', emptyPath.status === 200 && emptyPath.body?.currentPath === home, String(emptyPath.body?.currentPath ?? emptyPath.status)])

  const invalidPath = await postJson('http://127.0.0.1:3000/api/filesystem/browse', { path: 'undefined' })
  tests.push(['字符串 undefined 返回 404', invalidPath.status === 404 && invalidPath.body?.error === 'Directory does not exist', String(invalidPath.status)])

  const browseHome = await postJson('http://127.0.0.1:3000/api/filesystem/browse', { path: '/home' })
  tests.push(['有效目录浏览成功', browseHome.status === 200 && browseHome.body?.currentPath === '/home', String(browseHome.body?.currentPath ?? browseHome.status)])

  const proxyBrowse = await postJson('http://127.0.0.1:5173/api/filesystem/browse', {})
  tests.push(['Vite 代理访问成功', proxyBrowse.status === 200 && typeof proxyBrowse.body?.currentPath === 'string', String(proxyBrowse.status)])

  const tempDirName = `test-api-dir-${Date.now()}`
  const createDir = await postJson('http://127.0.0.1:3000/api/filesystem/create', {
    parentPath: home,
    dirName: tempDirName
  })
  const createdPath = createDir.body?.path
  tests.push(['创建新目录成功', createDir.status === 200 && createDir.body?.success === true && typeof createdPath === 'string', String(createdPath ?? createDir.status)])
  if (createdPath && fs.existsSync(createdPath)) {
    fs.rmdirSync(createdPath)
  }

  const duplicateDirName = `test-existing-${Date.now()}`
  fs.mkdirSync(path.join(home, duplicateDirName), { recursive: false })
  const duplicateDir = await postJson('http://127.0.0.1:3000/api/filesystem/create', {
    parentPath: home,
    dirName: duplicateDirName
  })
  tests.push(['拒绝重复目录', duplicateDir.status === 409 && duplicateDir.body?.success === false && duplicateDir.body?.error === 'Directory already exists', String(duplicateDir.status)])
  fs.rmdirSync(path.join(home, duplicateDirName))

  const traversalDir = await postJson('http://127.0.0.1:3000/api/filesystem/create', {
    parentPath: home,
    dirName: '../etc'
  })
  tests.push(['拒绝非法目录名', traversalDir.status === 400 && traversalDir.body?.error === 'Invalid directory name', String(traversalDir.status)])

  const validateHome = await postJson('http://127.0.0.1:3000/api/filesystem/validate', { path: home })
  tests.push(['验证可写目录成功', validateHome.status === 200 && validateHome.body?.valid === true && validateHome.body?.writable === true, JSON.stringify(validateHome.body)])

  const validateNew = await postJson('http://127.0.0.1:3000/api/filesystem/validate', { path: path.join(home, 'new-output-dir') })
  tests.push(['验证待创建目录成功', validateNew.status === 200 && validateNew.body?.valid === true && validateNew.body?.exists === false, JSON.stringify(validateNew.body)])

  const restricted = await postJson('http://127.0.0.1:3000/api/filesystem/browse', { path: '/root' })
  tests.push(['拒绝受限目录访问', restricted.status === 403 && typeof restricted.body?.error === 'string' && restricted.body.error.includes('Access denied'), String(restricted.status)])

  return tests
}

async function verifyWebSocketAndLogs() {
  const tests = []

  const health = await requestJson('http://127.0.0.1:3000/health')
  tests.push(['后端健康检查通过', health.status === 200, String(health.status)])

  const frontend = await requestJson('http://127.0.0.1:5173/')
  tests.push([
    '前端首页可访问',
    frontend.status === 200 && typeof frontend.body === 'string' && frontend.body.toLowerCase().includes('<!doctype html>'),
    String(frontend.status)
  ])

  const apiFile = fs.readFileSync(FRONTEND_API_FILE, 'utf8')
  const hasDynamicWs = apiFile.includes('return `${wsProtocol}//${hostname}:${backendPort}`')
  tests.push(['WebSocket URL 基于当前 hostname 构建', hasDynamicWs, 'frontend/src/utils/api.ts'])

  const backendLogExists = fs.existsSync(BACKEND_LOG)
  const backendLogText = backendLogExists ? fs.readFileSync(BACKEND_LOG, 'utf8') : ''
  const hasWebSocketLog = backendLogText.includes('WebSocket') || backendLogText.includes('socket.io')
  tests.push(['后端日志包含 WebSocket 初始化信息', hasWebSocketLog, backendLogExists ? 'logs/backend.log' : '日志不存在'])

  return tests
}

async function main() {
  const sections = [
    ['文件系统 API 与代理校验', await verifyFilesystemApi()],
    ['WebSocket 与运行日志校验', await verifyWebSocketAndLogs()]
  ]

  let failed = 0

  for (const [sectionTitle, tests] of sections) {
    console.log(`\n=== ${sectionTitle} ===`)
    for (const [name, passed, detail] of tests) {
      printResult(name, passed, detail)
      if (!passed) {
        failed += 1
      }
    }
  }

  console.log(`\n总计: ${failed === 0 ? '全部通过' : `失败 ${failed} 项`}`)
  process.exitCode = failed === 0 ? 0 : 1
}

await main()
