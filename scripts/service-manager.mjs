#!/usr/bin/env node

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import process from 'node:process'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const BACKEND_DIR = path.join(ROOT_DIR, 'backend')
const RUNTIME_DIR = path.join(ROOT_DIR, '.pids')
const LOG_DIR = path.join(ROOT_DIR, 'logs')
const PID_FILE = path.join(RUNTIME_DIR, 'service-manager.pid')
const STATE_FILE = path.join(RUNTIME_DIR, 'service-manager.json')
const NPM_COMMAND = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const LOG_FILES = {
  manager: path.join(LOG_DIR, 'manager.log'),
  backend: path.join(LOG_DIR, 'backend.log'),
  frontend: path.join(LOG_DIR, 'frontend.log')
}
const STARTUP_TIMEOUT_MS = 15000
const STOP_TIMEOUT_MS = 8000

function ensureRuntimeDirs() {
  fs.mkdirSync(RUNTIME_DIR, { recursive: true })
  fs.mkdirSync(LOG_DIR, { recursive: true })
}

function fileExists(filePath) {
  return fs.existsSync(filePath)
}

function readJson(filePath) {
  if (!fileExists(filePath)) {
    return null
  }

  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch {
    return null
  }
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

function removeFile(filePath) {
  if (fileExists(filePath)) {
    fs.rmSync(filePath, { force: true })
  }
}

function isProcessRunning(pid) {
  if (!pid || Number.isNaN(Number(pid))) {
    return false
  }

  try {
    process.kill(Number(pid), 0)
    return true
  } catch {
    return false
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isWindows() {
  return process.platform === 'win32'
}

function signalProcessTree(pid, signal) {
  if (!pid) {
    return
  }

  if (isWindows()) {
    const args = ['/PID', String(pid), '/T']
    if (signal === 'SIGKILL') {
      args.push('/F')
    }

    spawn('taskkill', args, {
      stdio: 'ignore',
      windowsHide: true
    })
    return
  }

  try {
    process.kill(-pid, signal)
    return
  } catch {
    // 进程组不存在时回退到单进程信号
  }

  try {
    process.kill(pid, signal)
  } catch {
    // 进程已退出时忽略
  }
}

function getManagerPid() {
  if (!fileExists(PID_FILE)) {
    return null
  }

  const content = fs.readFileSync(PID_FILE, 'utf8').trim()
  return content ? Number(content) : null
}

function getLocalIp() {
  const interfaces = os.networkInterfaces()

  for (const infos of Object.values(interfaces)) {
    for (const info of infos ?? []) {
      if (info.family === 'IPv4' && !info.internal) {
        return info.address
      }
    }
  }

  return null
}

function ensureBackendEnv() {
  const backendEnv = path.join(BACKEND_DIR, '.env')
  if (fileExists(backendEnv)) {
    return null
  }

  const candidates = [
    path.join(BACKEND_DIR, '.env.example'),
    path.join(ROOT_DIR, '.env.example')
  ]

  const template = candidates.find(fileExists)
  if (!template) {
    throw new Error('未找到可用的 .env.example 模板，无法创建 backend/.env')
  }

  fs.copyFileSync(template, backendEnv)
  return backendEnv
}

function formatCommand(command, args) {
  return [command, ...args].join(' ')
}

function isPortInUseError(error) {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'EADDRINUSE')
}

async function canBindPort(port) {
  return new Promise((resolve) => {
    const server = http.createServer()

    server.once('error', (error) => {
      if (isPortInUseError(error)) {
        resolve(false)
        return
      }

      resolve(false)
    })

    server.once('listening', () => {
      server.close(() => resolve(true))
    })

    server.listen(port, '0.0.0.0')
  })
}

async function assertPortsAvailable() {
  const [backendPortFree, frontendPortFree] = await Promise.all([
    canBindPort(3000),
    canBindPort(5173)
  ])

  const occupied = []
  if (!backendPortFree) {
    occupied.push(3000)
  }
  if (!frontendPortFree) {
    occupied.push(5173)
  }

  if (occupied.length > 0) {
    throw new Error(`端口已被占用: ${occupied.join(', ')}。请先执行 npm run services:stop，或手动释放对应端口后再启动。`)
  }
}

function createProbe(url) {
  return new Promise((resolve) => {
    const request = http.get(url, (response) => {
      response.resume()
      resolve(response.statusCode && response.statusCode < 500)
    })

    request.on('error', () => resolve(false))
    request.setTimeout(1200, () => {
      request.destroy()
      resolve(false)
    })
  })
}

async function collectServiceHealth() {
  const backend = await createProbe('http://127.0.0.1:3000/health')
  const frontend = await createProbe('http://127.0.0.1:5173/')
  return { backend, frontend }
}

async function waitForHealthyServices(timeoutMs) {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    const pid = getManagerPid()
    const pidOk = isProcessRunning(pid)
    const health = await collectServiceHealth()

    if (pidOk && health.backend && health.frontend) {
      return true
    }

    await sleep(500)
  }

  return false
}

function printAccessUrls() {
  const ip = getLocalIp()

  console.log('服务访问地址：')
  console.log('  前端: http://localhost:5173')
  console.log('  后端: http://localhost:3000')
  console.log('  健康检查: http://localhost:3000/health')

  if (ip) {
    console.log(`  局域网前端: http://${ip}:5173`)
    console.log(`  局域网后端: http://${ip}:3000`)
  }
}

async function startCommand() {
  ensureRuntimeDirs()

  const existingPid = getManagerPid()
  if (isProcessRunning(existingPid)) {
    console.log(`服务管理进程已在运行中 (PID: ${existingPid})`)
    printAccessUrls()
    return
  }

  removeFile(PID_FILE)
  removeFile(STATE_FILE)

  await assertPortsAvailable()

  const createdEnv = ensureBackendEnv()
  if (createdEnv) {
    console.log(`已自动创建配置文件：${path.relative(ROOT_DIR, createdEnv)}`)
  }

  const child = spawn(process.execPath, [__filename, 'run'], {
    cwd: ROOT_DIR,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: process.env
  })

  child.unref()

  const ready = await waitForHealthyServices(STARTUP_TIMEOUT_MS)

  if (!ready) {
    console.error('服务启动超时，请执行 npm run services:logs -- manager 查看日志。')
    process.exitCode = 1
    return
  }

  const pid = getManagerPid()
  console.log(`服务已启动 (PID: ${pid})`)
  printAccessUrls()
  console.log('常用命令：')
  console.log('  npm run services:status')
  console.log('  npm run services:logs -- all')
  console.log('  npm run services:stop')
}

async function stopManagerProcess(pid) {
  if (!isProcessRunning(pid)) {
    return true
  }

  signalProcessTree(pid, 'SIGTERM')

  const deadline = Date.now() + STOP_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (!isProcessRunning(pid)) {
      return true
    }

    await sleep(250)
  }

  signalProcessTree(pid, 'SIGKILL')

  await sleep(500)
  return !isProcessRunning(pid)
}

async function stopServicePidsFromState() {
  const state = readJson(STATE_FILE)
  const servicePids = [state?.backend?.pid, state?.frontend?.pid].filter(Boolean)

  if (servicePids.length === 0) {
    return
  }

  for (const pid of servicePids) {
    signalProcessTree(pid, 'SIGTERM')
  }

  await sleep(1500)

  for (const pid of servicePids) {
    if (isProcessRunning(pid)) {
      signalProcessTree(pid, 'SIGKILL')
    }
  }
}

async function stopCommand() {
  const pid = getManagerPid()

  if (!isProcessRunning(pid)) {
    await stopServicePidsFromState()
    removeFile(PID_FILE)
    removeFile(STATE_FILE)
    console.log('服务当前未运行。')
    return
  }

  const stopped = await stopManagerProcess(pid)
  if (!stopped) {
    console.error(`停止服务失败，请手动检查进程 ${pid}`)
    process.exitCode = 1
    return
  }

  await stopServicePidsFromState()
  removeFile(PID_FILE)
  removeFile(STATE_FILE)

  console.log('服务已停止。')
}

async function restartCommand() {
  await stopCommand()
  if (process.exitCode && process.exitCode !== 0) {
    return
  }

  await startCommand()
}

function formatStatus(value) {
  return value ? '可访问' : '不可访问'
}

function printLogPreview(service, logFile, lineCount = 5) {
  if (!fileExists(logFile)) {
    return
  }

  const content = fs.readFileSync(logFile, 'utf8')
  const lines = content.trimEnd().split(/\r?\n/)
  const preview = lines.slice(-lineCount)

  if (preview.length === 0) {
    return
  }

  console.log(`  ${service} 日志最后 ${preview.length} 行：`)
  for (const line of preview) {
    console.log(`    ${line}`)
  }
}

async function statusCommand() {
  const state = readJson(STATE_FILE)
  const pid = getManagerPid()
  const managerRunning = isProcessRunning(pid)
  const health = await collectServiceHealth()
  const ip = getLocalIp()

  console.log('服务状态')
  console.log(`  管理进程: ${managerRunning ? '运行中' : '未运行'}${pid ? ` (PID: ${pid})` : ''}`)

  if (state?.startedAt) {
    console.log(`  启动时间: ${state.startedAt}`)
  }

  console.log(`  后端: ${formatStatus(health.backend)}`)
  if (state?.backend?.pid) {
    console.log(`    PID: ${state.backend.pid}`)
  }
  console.log('    地址: http://localhost:3000/health')

  console.log(`  前端: ${formatStatus(health.frontend)}`)
  if (state?.frontend?.pid) {
    console.log(`    PID: ${state.frontend.pid}`)
  }
  console.log('    地址: http://localhost:5173')

  if (ip) {
    console.log(`  局域网前端: http://${ip}:5173`)
    console.log(`  局域网后端: http://${ip}:3000`)
  }

  printLogPreview('manager', LOG_FILES.manager)
  printLogPreview('backend', LOG_FILES.backend)
  printLogPreview('frontend', LOG_FILES.frontend)
}

function getLogFile(service) {
  if (service === 'all') {
    return null
  }

  const file = LOG_FILES[service]
  if (!file) {
    throw new Error(`未知日志类型: ${service}`)
  }

  return file
}

function readLastLines(logFile, lineCount) {
  if (!fileExists(logFile)) {
    return ''
  }

  const content = fs.readFileSync(logFile, 'utf8')
  return content.split(/\r?\n/).slice(-lineCount).join('\n').trim()
}

function printLogs(service, lineCount) {
  const targets = service === 'all'
    ? Object.entries(LOG_FILES)
    : [[service, getLogFile(service)]]

  for (const [name, file] of targets) {
    console.log(`===== ${name} =====`)
    if (!fileExists(file)) {
      console.log('日志文件不存在。')
      console.log('')
      continue
    }

    const content = readLastLines(file, lineCount)
    console.log(content || '日志为空。')
    console.log('')
  }
}

function followLogFile(logFile) {
  let position = fileExists(logFile) ? fs.statSync(logFile).size : 0

  const printDiff = () => {
    if (!fileExists(logFile)) {
      return
    }

    const nextSize = fs.statSync(logFile).size
    if (nextSize <= position) {
      return
    }

    const stream = fs.createReadStream(logFile, {
      start: position,
      end: nextSize - 1,
      encoding: 'utf8'
    })

    stream.on('data', (chunk) => process.stdout.write(chunk))
    position = nextSize
  }

  const timer = setInterval(printDiff, 500)
  printDiff()

  process.on('SIGINT', () => {
    clearInterval(timer)
    process.exit(0)
  })
}

function parseLogsArgs(args) {
  let service = 'all'
  let follow = false
  let lineCount = 50

  for (let index = 0; index < args.length; index += 1) {
    const value = args[index]

    if (['manager', 'backend', 'frontend', 'all'].includes(value)) {
      service = value
      continue
    }

    if (value === '-f' || value === '--follow') {
      follow = true
      continue
    }

    if (value === '-n' || value === '--lines') {
      const count = Number(args[index + 1])
      if (!Number.isFinite(count) || count <= 0) {
        throw new Error('日志行数必须是正整数')
      }
      lineCount = count
      index += 1
      continue
    }

    throw new Error(`未知参数: ${value}`)
  }

  return { service, follow, lineCount }
}

function logsCommand(args) {
  const { service, follow, lineCount } = parseLogsArgs(args)
  printLogs(service, lineCount)

  if (!follow) {
    return
  }

  if (service === 'all') {
    throw new Error('实时跟踪暂不支持 all，请指定 manager、backend 或 frontend')
  }

  followLogFile(getLogFile(service))
}

async function runCommand() {
  ensureRuntimeDirs()
  ensureBackendEnv()

  const managerLogStream = fs.createWriteStream(LOG_FILES.manager, { flags: 'a' })
  const backendLogStream = fs.createWriteStream(LOG_FILES.backend, { flags: 'a' })
  const frontendLogStream = fs.createWriteStream(LOG_FILES.frontend, { flags: 'a' })
  let shuttingDown = false
  const children = new Map()
  const state = {
    managerPid: process.pid,
    startedAt: new Date().toISOString(),
    backend: null,
    frontend: null
  }

  const writeState = () => {
    writeJson(STATE_FILE, state)
    fs.writeFileSync(PID_FILE, `${process.pid}\n`, 'utf8')
  }

  const logManager = (message) => {
    managerLogStream.write(`[${new Date().toISOString()}] ${message}\n`)
  }

  const attachStream = (name, stream, output) => {
    stream.on('data', (chunk) => {
      output.write(chunk)
    })
    stream.on('error', (error) => {
      logManager(`${name} 日志流异常: ${error.message}`)
    })
  }

  const cleanupFiles = () => {
    removeFile(PID_FILE)
    removeFile(STATE_FILE)
  }

  const stopChild = async (name) => {
    const child = children.get(name)
    if (!child) {
      return
    }

    await new Promise((resolve) => {
      let finished = false

      const done = () => {
        if (finished) {
          return
        }
        finished = true
        resolve()
      }

      child.once('exit', done)

      signalProcessTree(child.pid, 'SIGTERM')

      setTimeout(() => {
        if (!finished) {
          signalProcessTree(child.pid, 'SIGKILL')
        }
      }, 5000)

      setTimeout(done, 6000)
    })
  }

  const shutdown = async (exitCode = 0) => {
    if (shuttingDown) {
      return
    }

    shuttingDown = true
    logManager('开始关闭服务管理进程')

    await stopChild('backend')
    await stopChild('frontend')

    cleanupFiles()
    managerLogStream.end()
    backendLogStream.end()
    frontendLogStream.end()
    process.exit(exitCode)
  }

  const spawnService = (name, command, args, cwd, logStream) => {
    logManager(`启动 ${name}: ${formatCommand(command, args)}`)

    const child = spawn(command, args, {
      cwd,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: !isWindows(),
      windowsHide: true
    })

    children.set(name, child)
    state[name] = {
      pid: child.pid,
      command: formatCommand(command, args),
      startedAt: new Date().toISOString()
    }
    writeState()

    attachStream(name, child.stdout, logStream)
    attachStream(name, child.stderr, logStream)

    child.on('error', async (error) => {
      logManager(`${name} 启动失败: ${error.message}`)
      await shutdown(1)
    })

    child.on('exit', async (code, signal) => {
      state[name] = {
        ...state[name],
        pid: null,
        stoppedAt: new Date().toISOString(),
        exitCode: code,
        exitSignal: signal
      }
      writeState()
      children.delete(name)

      if (!shuttingDown) {
        logManager(`${name} 已退出，code=${code}, signal=${signal}`)
        await shutdown(code ?? 1)
      }
    })

    return child
  }

  process.on('SIGTERM', () => {
    void shutdown(0)
  })
  process.on('SIGINT', () => {
    void shutdown(0)
  })
  process.on('uncaughtException', async (error) => {
    logManager(`未捕获异常: ${error.stack ?? error.message}`)
    await shutdown(1)
  })
  process.on('unhandledRejection', async (reason) => {
    logManager(`未处理的 Promise 拒绝: ${String(reason)}`)
    await shutdown(1)
  })

  writeState()
  spawnService('backend', NPM_COMMAND, ['run', 'dev', '--workspace=backend'], ROOT_DIR, backendLogStream)
  spawnService('frontend', NPM_COMMAND, ['run', 'dev', '--workspace=frontend'], ROOT_DIR, frontendLogStream)
  logManager('前后端服务已交由管理进程托管')
}

async function main() {
  const [command = 'status', ...args] = process.argv.slice(2)

  try {
    switch (command) {
      case 'start':
        await startCommand()
        break
      case 'stop':
        await stopCommand()
        break
      case 'restart':
        await restartCommand()
        break
      case 'status':
        await statusCommand()
        break
      case 'logs':
        logsCommand(args)
        break
      case 'run':
        await runCommand()
        break
      default:
        throw new Error(`未知命令: ${command}`)
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}

await main()
