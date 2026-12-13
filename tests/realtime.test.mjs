// Realtime SignalR (backend feat/realtime-signalr-notifications 452ca4a): kiểm gói tin v1, địa chỉ hub, gói tin -> nhóm query theo
// vai trò, gộp / bỏ lặp, vòng đời kết nối với hub giả, và cách React Query tải lại khi có gói tin. Chạy: npm test
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, test } from 'node:test'
import { QueryClient, QueryObserver } from '@tanstack/query-core'
import {
  createBatcher,
  createDedupe,
  mergeKeys,
  refreshActive,
  resyncActive,
} from '../src/services/realtime/batcher.ts'
import { errorStatus, retryDelayMs, startRealtimeSession } from '../src/services/realtime/connection.ts'
import { HUB_METHOD, parseEnvelope } from '../src/services/realtime/contract.ts'
import { resolveHubUrl } from '../src/services/realtime/hubUrl.ts'
import { FAMILIES, familiesFor, resyncFamilies } from '../src/services/realtime/routing.ts'

// Gói tin mẫu A-F của đặc tả (GUID / giờ giả, không phải dữ liệu khách)
const A = {
  version: 1,
  eventId: '11111111-1111-4111-8111-111111111111',
  eventType: 'NotificationCreated',
  source: 'IN_APP',
  notificationType: 'CONTRACT_DEPOSIT_RECEIVED',
  resourceType: 'Notification',
  resourceId: '11111111-1111-4111-8111-111111111111',
  occurredAt: '2026-11-28T06:45:00+00:00',
}
const B = { ...A, eventType: 'NotificationRead', occurredAt: '2026-11-28T06:46:00+00:00' }
const C = {
  ...A,
  eventId: '22222222-2222-4222-8222-222222222222',
  notificationType: 'PACKAGE_EXPIRING',
  resourceType: 'ServiceSubscription',
  resourceId: '33333333-3333-4333-8333-333333333333',
  occurredAt: '2026-11-28T06:45:01Z',
}
const D = {
  ...A,
  eventId: '44444444-4444-4444-8444-444444444444',
  source: 'SCHEDULING',
  notificationType: 'ACCEPTANCE_REMINDER',
  resourceType: 'Appointment',
  resourceId: '55555555-5555-4555-8555-555555555555',
  occurredAt: '2026-11-28T06:45:02Z',
}
const E = {
  ...A,
  eventId: '66666666-6666-4666-8666-666666666666',
  source: 'DISPATCH',
  notificationType: 'DISPATCH_PROPOSAL_CREATED',
  resourceType: 'DispatchRequest',
  resourceId: '77777777-7777-4777-8777-777777777777',
  occurredAt: '2026-11-28T06:45:03Z',
}
const F = {
  ...A,
  eventId: '88888888-8888-4888-8888-888888888888',
  notificationType: 'COMPLETION_REJECTED',
  resourceType: 'ServiceRequest',
  resourceId: '99999999-9999-4999-8999-999999999999',
  occurredAt: '2026-11-28T06:45:04Z',
}
const FIXTURES = { A, B, C, D, E, F }
const ROLES = ['customer', 'technician', 'sales', 'manager', 'admin']
const env = (over) => parseEnvelope({ ...A, ...over })

describe('FE-RT-04/05 gói tin v1', () => {
  test('A-F hợp lệ, giữ đúng giá trị', () => {
    for (const [name, raw] of Object.entries(FIXTURES)) {
      const json = JSON.parse(JSON.stringify(raw))
      assert.deepEqual(parseEnvelope(json), raw, name)
    }
  })

  test('resourceId null hoặc thiếu đều thành null', () => {
    assert.equal(parseEnvelope({ ...A, resourceId: null })?.resourceId, null)
    const { resourceId: _drop, ...noId } = A
    assert.equal(parseEnvelope(noId)?.resourceId, null)
  })

  test('giờ có phần lẻ giây vẫn nhận', () => {
    assert.ok(parseEnvelope({ ...A, occurredAt: '2026-11-28T06:45:00.1234567+00:00' }))
    assert.ok(parseEnvelope({ ...A, occurredAt: '2026-11-28T06:45:00.123Z' }))
  })

  test('gói tin hỏng bị bỏ, không ném lỗi', () => {
    const bad = [
      null,
      undefined,
      'x',
      42,
      [A],
      {},
      { ...A, version: 2 },
      { ...A, version: '1' },
      { ...A, eventId: 'abc' },
      { ...A, eventId: '' },
      { ...A, eventType: 'NotificationDeleted' },
      { ...A, source: 'EMAIL' },
      { ...A, resourceType: 'Contract' },
      { ...A, resourceId: 'not-a-guid' },
      { ...A, resourceId: 5 },
      { ...A, notificationType: '' },
      { ...A, notificationType: 7 },
      { ...A, occurredAt: 'yesterday' },
      { ...A, occurredAt: '2026-11-28' },
      { ...A, occurredAt: '2026-13-45T99:00:00Z' },
      // Bọc kiểu REST không phải định dạng của hub
      { isSuccess: true, data: A, error: null, traceId: 't' },
    ]
    for (const raw of bad) assert.equal(parseEnvelope(raw), null, JSON.stringify(raw))
  })

  test('mã thông báo lạ vẫn nhận; trường lạ bị bỏ', () => {
    const parsed = parseEnvelope({ ...A, notificationType: 'SOMETHING_NEW', amount: 999, message: 'x' })
    assert.equal(parsed?.notificationType, 'SOMETHING_NEW')
    assert.equal('amount' in parsed, false)
    assert.equal('message' in parsed, false)
  })
})

describe('FE-RT-03 địa chỉ hub', () => {
  const base = { enabled: 'true', hubUrl: '', dev: false, pageProtocol: 'https:' }
  const cases = [
    // [mô tả, input, kết quả]
    ['tắt', { enabled: 'false', apiBase: 'https://api.example.test/api' }, null],
    ['không khai', { enabled: undefined, apiBase: 'https://api.example.test/api' }, null],
    ['https /api', { apiBase: 'https://api.example.test/api' }, 'https://api.example.test/hubs/realtime'],
    [
      'https /api/ (dấu / cuối)',
      { apiBase: 'https://api.example.test/api/' },
      'https://api.example.test/hubs/realtime',
    ],
    ['tiền tố triển khai', { apiBase: 'https://api.example.test/x/api' }, 'https://api.example.test/x/hubs/realtime'],
    ['/api/v2 mơ hồ', { apiBase: 'https://api.example.test/api/v2' }, null],
    ['/api/v1/api mơ hồ', { apiBase: 'https://api.example.test/api/v1/api' }, null],
    ['dev /api qua proxy', { dev: true, apiBase: '/api' }, '/hubs/realtime'],
    ['dev /api/', { dev: true, apiBase: '/api/' }, '/hubs/realtime'],
    ['prod tương đối (vercel không chuyển /hubs)', { apiBase: '/api' }, null],
    ['dev tương đối có tiền tố', { dev: true, apiBase: '/backend/api' }, null],
    ['http công khai', { apiBase: 'http://160.187.1.242:8080/api' }, null],
    ['http công khai khi dev', { dev: true, pageProtocol: 'http:', apiBase: 'http://160.187.1.242:8080/api' }, null],
    [
      'http localhost khi dev',
      { dev: true, pageProtocol: 'http:', apiBase: 'http://localhost:8080/api' },
      'http://localhost:8080/hubs/realtime',
    ],
    ['http localhost từ trang https', { dev: true, apiBase: 'http://localhost:8080/api' }, null],
    [
      'khai rõ https',
      { hubUrl: 'https://rt.example.test/hubs/realtime', apiBase: '/api' },
      'https://rt.example.test/hubs/realtime',
    ],
    [
      'khai rõ thắng suy luận',
      { hubUrl: 'https://rt.example.test/hubs/realtime/', apiBase: 'https://api.example.test/api' },
      'https://rt.example.test/hubs/realtime',
    ],
    ['khai rõ /api/hubs', { hubUrl: 'https://rt.example.test/api/hubs/realtime', apiBase: '/api' }, null],
    ['khai rõ sai đường dẫn', { hubUrl: 'https://rt.example.test/hubs/other', apiBase: '/api' }, null],
    ['khai rõ /negotiate', { hubUrl: 'https://rt.example.test/hubs/realtime/negotiate', apiBase: '/api' }, null],
    [
      'khai rõ có query token',
      { hubUrl: 'https://rt.example.test/hubs/realtime?access_token=x', apiBase: '/api' },
      null,
    ],
    ['khai rõ có fragment', { hubUrl: 'https://rt.example.test/hubs/realtime#x', apiBase: '/api' }, null],
    ['khai rõ có user:pass', { hubUrl: 'https://u:p@rt.example.test/hubs/realtime', apiBase: '/api' }, null],
    ['khai rõ http công khai', { hubUrl: 'http://rt.example.test/hubs/realtime', apiBase: '/api' }, null],
    ['khai rõ ws://', { hubUrl: 'ws://rt.example.test/hubs/realtime', apiBase: '/api' }, null],
    ['khai rõ tương đối ở prod', { hubUrl: '/hubs/realtime', apiBase: '/api' }, null],
    ['khai rõ tương đối ở dev', { dev: true, hubUrl: '/hubs/realtime', apiBase: '/api' }, '/hubs/realtime'],
    ['khai rõ rác', { hubUrl: 'not a url', apiBase: '/api' }, null],
  ]
  for (const [name, input, expected] of cases)
    test(name, () => assert.equal(resolveHubUrl({ ...base, ...input }), expected))

  test('kết quả không bao giờ chứa /api/hubs', () => {
    for (const [, input] of cases) {
      const url = resolveHubUrl({ ...base, ...input })
      if (url) assert.ok(url.endsWith('/hubs/realtime') && !url.includes('/api/'), url)
    }
  })
})

describe('FE-RT-06/09/10/11 gói tin -> nhóm query theo vai trò', () => {
  test('khách: A (hợp đồng, resourceId là mã thông báo) chỉ tải lại theo tiền tố', () => {
    assert.deepEqual(familiesFor('customer', env({})), [
      'customer.notifications',
      'customer.contracts',
      'customer.paymentPlan',
      'customer.installations',
      'customer.installationSchedules',
    ])
  })

  test('khách: đã đọc (B, cùng eventId với A) chỉ tải lại danh sách thông báo', () => {
    assert.deepEqual(familiesFor('customer', parseEnvelope(B)), ['customer.notifications'])
  })

  test('khách: C gói sắp hết hạn -> gói dịch vụ, không đụng hợp đồng', () => {
    assert.deepEqual(familiesFor('customer', parseEnvelope(C)), ['customer.notifications', 'customer.subscriptions'])
  })

  test('khách: yêu cầu dịch vụ, khảo sát, thi công', () => {
    assert.deepEqual(familiesFor('customer', parseEnvelope(F)), ['customer.notifications', 'customer.serviceRequests'])
    assert.deepEqual(familiesFor('customer', env({ notificationType: 'SURVEY_APPOINTMENT_CONFIRMED' })), [
      'customer.notifications',
      'customer.bookings',
      'customer.dispatch',
    ])
    assert.deepEqual(familiesFor('customer', env({ notificationType: 'INSTALLATION_STARTED' })), [
      'customer.notifications',
      'customer.installations',
      'customer.installationSchedules',
    ])
    assert.ok(
      familiesFor('customer', env({ notificationType: 'INSTALLATION_ACCEPTANCE_REQUESTED' })).includes(
        'customer.paymentPlan',
      ),
    )
    assert.deepEqual(
      familiesFor('customer', env({ notificationType: 'PACKAGE_PAID', resourceType: 'ServiceRequest' })),
      ['customer.notifications', 'customer.serviceRequests', 'customer.subscriptions'],
    )
  })

  test('khách: mã lạ vẫn tải lại danh sách thông báo, không đoán thêm', () => {
    assert.deepEqual(familiesFor('customer', env({ notificationType: 'BRAND_NEW' })), ['customer.notifications'])
  })

  test('khách: gói tin SCHEDULING / DISPATCH (dành cho nhân viên) không tải gì', () => {
    assert.deepEqual(familiesFor('customer', parseEnvelope(D)), [])
    assert.deepEqual(familiesFor('customer', parseEnvelope(E)), [])
  })

  test('kỹ thuật viên: lịch hẹn / điều phối -> việc của tôi; IN_APP -> lượt hẹn dịch vụ', () => {
    assert.deepEqual(familiesFor('technician', parseEnvelope(D)), ['technician.jobs'])
    assert.deepEqual(familiesFor('technician', parseEnvelope(E)), ['technician.jobs'])
    assert.deepEqual(
      familiesFor('technician', env({ notificationType: 'VISIT_ASSIGNED', resourceType: 'ServiceRequest' })),
      ['technician.visits'],
    )
  })

  test('kinh doanh: lịch hẹn -> yêu cầu khảo sát; IN_APP -> việc hậu mãi', () => {
    assert.deepEqual(familiesFor('sales', parseEnvelope(D)), ['staff.surveys'])
    assert.deepEqual(
      familiesFor('sales', env({ notificationType: 'SALES_TASK_CREATED', resourceType: 'ServiceRequest' })),
      ['sales.afterSales'],
    )
  })

  test('quản lý / quản trị: điều phối, khách từ chối sửa (F), đối soát gói', () => {
    for (const role of ['manager', 'admin']) {
      assert.deepEqual(familiesFor(role, parseEnvelope(E)), ['staff.dispatch', 'staff.surveys'])
      assert.deepEqual(familiesFor(role, parseEnvelope(F)), ['manager.afterSales'])
      assert.deepEqual(familiesFor(role, env({ notificationType: 'PACKAGE_RECONCILIATION' })), [
        'manager.bundledPackages',
      ])
      assert.deepEqual(familiesFor(role, parseEnvelope(D)), ['staff.surveys'])
    }
  })

  test('Business V4: gói tin CONTRACT_* chỉ là tín hiệu tải lại hợp đồng, gói ký, khoản trả của kỹ thuật viên / quản lý / quản trị', () => {
    for (const type of [
      'CONTRACT_AWAITING_COMPANY_SIGNATURE',
      'CONTRACT_SIGNED_IN_APP',
      'CONTRACT_REJECTED_BY_MANAGER',
    ])
      for (const role of ['technician', 'manager', 'admin'])
        assert.deepEqual(familiesFor(role, env({ notificationType: type })), ['staff.contracts'], `${role} ${type}`)
    // Kinh doanh không nhận gói tin hợp đồng; khách giữ nhóm của khách
    assert.deepEqual(familiesFor('sales', env({ notificationType: 'CONTRACT_SIGNED_IN_APP' })), ['sales.afterSales'])
    assert.ok(
      familiesFor('customer', env({ notificationType: 'CONTRACT_READY_FOR_SIGNATURE' })).includes('customer.contracts'),
    )
    for (const role of ['technician', 'manager', 'admin'])
      assert.ok(resyncFamilies(role).includes('staff.contracts'), role)
    for (const role of ['customer', 'sales']) assert.ok(!resyncFamilies(role).includes('staff.contracts'), role)
  })

  test('41c6517: báo công trình chưa an toàn chỉ tải lại dự án thi công của quản lý / quản trị', () => {
    const issue = env({ notificationType: 'SITE_SAFETY_ISSUE_REPORTED' })
    for (const role of ['manager', 'admin']) {
      assert.deepEqual(familiesFor(role, issue), ['staff.installations'], role)
      assert.ok(resyncFamilies(role).includes('staff.installations'), role)
    }
    for (const role of ['customer', 'technician', 'sales']) {
      assert.ok(!familiesFor(role, issue).includes('staff.installations'), role)
      assert.ok(!resyncFamilies(role).includes('staff.installations'), role)
    }
  })

  test('nhân viên không bao giờ tải nhóm của khách, kể cả khi đồng bộ lại', () => {
    for (const role of ROLES.slice(1)) {
      for (const raw of Object.values(FIXTURES)) {
        for (const f of familiesFor(role, parseEnvelope(raw))) assert.ok(!f.startsWith('customer.'), `${role} ${f}`)
      }
      for (const f of resyncFamilies(role)) assert.ok(!f.startsWith('customer.'), `${role} resync ${f}`)
      // Nhân viên không có API đã đọc
      assert.deepEqual(familiesFor(role, parseEnvelope(B)), [])
    }
  })

  test('khách đồng bộ lại chỉ nhóm của khách, gồm danh sách thông báo', () => {
    const resync = resyncFamilies('customer')
    assert.ok(resync.includes('customer.notifications'))
    assert.ok(resync.every((f) => f.startsWith('customer.')))
  })

  test('thu tiền, phiếu thu chỉ tải lại khi nối lại, cho người đọc được bàn thu tiền; không gồm sổ tiền chưa áp', () => {
    for (const role of ['sales', 'manager', 'admin']) assert.ok(resyncFamilies(role).includes('staff.payments'), role)
    for (const role of ['customer', 'technician']) assert.ok(!resyncFamilies(role).includes('staff.payments'), role)
    // Backend không có gói tin nào cho phiếu thu / tiền mặt
    for (const role of ROLES)
      for (const raw of Object.values(FIXTURES))
        assert.ok(!familiesFor(role, parseEnvelope(raw)).includes('staff.payments'))
    const src = readFileSync(new URL('../src/services/realtime/queryFamilies.ts', import.meta.url), 'utf8')
    const block = src.slice(src.indexOf("'staff.payments':"), src.indexOf("'sales.afterSales':"))
    assert.ok(block.includes("paymentDeskKeys.all, 'list'"))
    assert.ok(!/unapplied|adminFinance/.test(block))
  })

  test('mọi nhóm đều có trong FAMILIES', () => {
    for (const role of ROLES)
      for (const raw of Object.values(FIXTURES))
        for (const f of [...familiesFor(role, parseEnvelope(raw)), ...resyncFamilies(role)])
          assert.ok(FAMILIES.includes(f))
  })

  test('FE-RT-09/10: khoá thật chỉ lấy từ factory có sẵn và không nhận mã nào từ gói tin', () => {
    const src = readFileSync(new URL('../src/services/realtime/queryFamilies.ts', import.meta.url), 'utf8')
    // Không gọi factory có tham số (detail(id), mine(id), visit(id)...), chỉ tiền tố
    assert.deepEqual(src.match(/Keys\.\w+\([^)]+\)/g), null)
    assert.ok(!/resourceId|eventId/.test(src.replace(/\/\/.*$/gm, '')))
    for (const f of FAMILIES) assert.ok(src.includes(`'${f}':`), f)
    // Không gồm dữ liệu năng lượng, ảnh, giờ trống
    assert.ok(!/energy\(|evidence|slots|availability\(/.test(src.replace(/\/\/.*$/gm, '')))
  })
})

describe('FE-RT-07 gộp và bỏ lặp', () => {
  function fakeTimers() {
    const timers = []
    return {
      timers,
      setTimer: (run, ms) => {
        const t = { run, ms, done: false }
        timers.push(t)
        return t
      },
      clearTimer: (t) => {
        t.done = true
      },
      fire() {
        for (const t of timers.splice(0)) if (!t.done) t.run()
      },
    }
  }

  test('khoá con bị gộp vào khoá cha, khoá trùng bỏ', () => {
    assert.deepEqual(mergeKeys([['a', 'b', 'c'], ['a', 'b'], ['a', 'b'], ['x'], ['a', 'bc']]), [
      ['a', 'b'],
      ['x'],
      ['a', 'bc'],
    ])
  })

  test('500 gói tin trong một cửa sổ -> một lượt tải lại', () => {
    const t = fakeTimers()
    const flushes = []
    const batcher = createBatcher((keys) => flushes.push(keys), 150, t)
    for (let i = 0; i < 500; i++) batcher.add([['customer-service-requests', 'notifications'], ['customer-contracts']])
    assert.equal(t.timers.length, 1)
    t.fire()
    assert.equal(flushes.length, 1)
    assert.deepEqual(flushes[0], [['customer-service-requests', 'notifications'], ['customer-contracts']])
  })

  test('gói tin đến sau lượt tải lại tạo lượt tiếp theo (tải lại cuối)', () => {
    const t = fakeTimers()
    const flushes = []
    const batcher = createBatcher((keys) => flushes.push(keys), 150, t)
    batcher.add([['a']])
    t.fire()
    batcher.add([['a']])
    t.fire()
    assert.equal(flushes.length, 2)
  })

  test('dispose bỏ việc đang chờ', () => {
    const t = fakeTimers()
    const flushes = []
    const batcher = createBatcher((keys) => flushes.push(keys), 150, t)
    batcher.add([['a']])
    batcher.dispose()
    t.fire()
    assert.equal(flushes.length, 0)
  })

  test('tạo và đã đọc cùng eventId đều qua; gói tin lặp bị bỏ; có giới hạn', () => {
    const d = createDedupe(3)
    assert.equal(d.check(A), false)
    assert.equal(d.check(B), false)
    assert.equal(d.check(A), true)
    assert.equal(d.check(C), false)
    assert.equal(d.check(D), false)
    // A là mục cũ nhất, đã bị bỏ khi vượt giới hạn
    assert.equal(d.check(A), false)
    d.clear()
    assert.equal(d.check(B), false)
  })
})

/** Hub giả: start / stop điều khiển được, ghi lại mọi lần gọi */
function fakeHub() {
  const hub = {
    handlers: new Map(),
    closeCallbacks: [],
    reconnectedCallbacks: [],
    reconnectingCallbacks: [],
    starts: 0,
    stops: 0,
    pendingStart: null,
    on(method, h) {
      if (!hub.handlers.has(method)) hub.handlers.set(method, new Set())
      hub.handlers.get(method).add(h)
    },
    off(method, h) {
      hub.handlers.get(method)?.delete(h)
    },
    onreconnected: (cb) => hub.reconnectedCallbacks.push(cb),
    onreconnecting: (cb) => hub.reconnectingCallbacks.push(cb),
    onclose: (cb) => hub.closeCallbacks.push(cb),
    start() {
      hub.starts += 1
      return new Promise((resolve, reject) => {
        hub.pendingStart = { resolve, reject }
      })
    },
    stop() {
      hub.stops += 1
      hub.pendingStart?.reject(new Error('The connection was stopped during negotiation.'))
      hub.pendingStart = null
      return Promise.resolve()
    },
    send(arg) {
      for (const h of hub.handlers.get(HUB_METHOD) ?? []) h(arg)
    },
    listenerCount: () => hub.handlers.get(HUB_METHOD)?.size ?? 0,
  }
  return hub
}

function sessionHarness(over = {}) {
  const hub = fakeHub()
  const timers = []
  let online = null
  const events = []
  const sinces = []
  let clock = 1000
  let synced = 0
  const session = startRealtimeSession({
    hub,
    onEnvelope: (e) => events.push(e),
    onSynced: (since) => {
      synced += 1
      sinces.push(since)
    },
    setTimer: (run, ms) => {
      const t = { run, ms, done: false }
      timers.push(t)
      return t
    },
    clearTimer: (t) => (t.done = true),
    random: () => 0.5,
    now: () => clock,
    onOnline: (run) => {
      online = run
      return () => (online = null)
    },
    ...over,
  })
  const tick = () => new Promise((r) => setImmediate(r))
  return {
    hub,
    session,
    events,
    timers,
    live: () => timers.filter((t) => !t.done),
    synced: () => synced,
    sinces,
    setClock: (t) => (clock = t),
    goOnline: () => online?.(),
    hasOnline: () => online !== null,
    tick,
    fireTimer: async () => {
      const t = timers.find((x) => !x.done)
      t.done = true
      t.run()
      await tick()
    },
  }
}

describe('FE-RT-02/12/13/15/16/17 vòng đời kết nối (hub giả)', () => {
  test('một listener, một lần start, đồng bộ lại sau khi kết nối', async () => {
    const h = sessionHarness()
    await h.tick()
    assert.equal(h.hub.starts, 1)
    assert.equal(h.hub.listenerCount(), 1)
    h.hub.pendingStart.resolve()
    await h.tick()
    assert.equal(h.synced(), 1)
    h.hub.send(A)
    h.hub.send({ ...A, version: 9 })
    h.hub.send('rác')
    assert.equal(h.events.length, 1)
    assert.equal(h.live().length, 0)
  })

  test('start lỗi: thử lại theo nấc 2/5/10/30 giây rồi mỗi phút, không chạy chồng', async () => {
    const h = sessionHarness()
    const delays = []
    for (let i = 0; i < 6; i++) {
      await h.tick()
      h.hub.pendingStart.reject(new Error('Failed to fetch'))
      await h.tick()
      assert.equal(h.live().length, 1)
      delays.push(h.live()[0].ms)
      await h.fireTimer()
    }
    assert.deepEqual(delays, [2000, 5000, 10000, 30000, 60000, 60000])
    assert.equal(h.synced(), 0)
  })

  test('404 / 401 / 429 chờ lâu, không dồn', () => {
    const notFound = new Error("Failed to complete negotiation with the server: Error: Not Found: Status code '404'")
    assert.equal(errorStatus(notFound), 404)
    assert.equal(retryDelayMs(notFound, 0), 15 * 60_000)
    assert.equal(retryDelayMs({ statusCode: 401, message: '' }, 0), 5 * 60_000)
    assert.equal(retryDelayMs({ statusCode: 403 }, 3), 5 * 60_000)
    assert.equal(retryDelayMs(new Error("Unauthorized: Status code '429'"), 0), 2 * 60_000)
    assert.equal(retryDelayMs(new Error("Status code '503'"), 0), 2000)
    assert.equal(retryDelayMs(new TypeError('Failed to fetch'), 9), 60_000)
    assert.equal(errorStatus(undefined), null)
  })

  test('có mạng lại thì thử ngay, đặt lại nấc chờ', async () => {
    const h = sessionHarness()
    await h.tick()
    h.hub.pendingStart.reject(new Error('offline'))
    await h.tick()
    h.goOnline()
    await h.tick()
    assert.equal(h.hub.starts, 2)
    assert.equal(h.live().length, 0)
    h.hub.pendingStart.reject(new Error('offline'))
    await h.tick()
    assert.equal(h.live()[0].ms, 2000)
  })

  test('SDK bỏ cuộc (onclose) thì hẹn giờ start lại; nối lại thì đồng bộ lại', async () => {
    const h = sessionHarness()
    await h.tick()
    h.hub.pendingStart.resolve()
    await h.tick()
    h.hub.reconnectedCallbacks.forEach((cb) => cb())
    assert.equal(h.synced(), 2)
    h.hub.closeCallbacks.forEach((cb) => cb(new Error('closed')))
    assert.equal(h.live().length, 1)
    await h.fireTimer()
    assert.equal(h.hub.starts, 2)
    h.hub.pendingStart.resolve()
    await h.tick()
    assert.equal(h.synced(), 3)
  })

  test('đồng bộ lại kèm lúc bắt đầu kết nối / nối lại', async () => {
    const h = sessionHarness()
    await h.tick()
    h.setClock(5000)
    h.hub.pendingStart.resolve()
    await h.tick()
    h.setClock(9000)
    h.hub.reconnectingCallbacks.forEach((cb) => cb(new Error('lost')))
    h.setClock(12000)
    h.hub.reconnectedCallbacks.forEach((cb) => cb())
    assert.deepEqual(h.sinces, [1000, 9000])
  })

  test('dừng khi đang start: không đồng bộ, không hẹn giờ, bỏ listener, bỏ nghe online', async () => {
    const h = sessionHarness()
    await h.tick()
    await h.session.stop()
    await h.tick()
    h.hub.closeCallbacks.forEach((cb) => cb(new Error('closed')))
    assert.equal(h.synced(), 0)
    assert.equal(h.live().length, 0)
    assert.equal(h.hub.listenerCount(), 0)
    assert.equal(h.hasOnline(), false)
    h.hub.send(A)
    assert.equal(h.events.length, 0)
  })

  test('dừng khi đang chờ thử lại: huỷ hẹn giờ', async () => {
    const h = sessionHarness()
    await h.tick()
    h.hub.pendingStart.reject(new Error('x'))
    await h.tick()
    assert.equal(h.live().length, 1)
    await h.session.stop()
    assert.equal(h.live().length, 0)
  })

  test('stop của SDK lỗi cũng không ném ra ngoài', async () => {
    const h = sessionHarness()
    h.hub.stop = () => Promise.reject(new Error('boom'))
    await h.tick()
    await assert.doesNotReject(h.session.stop())
  })

  test('phiên mới chờ phiên cũ dừng hẳn (StrictMode, đổi tài khoản A -> B)', async () => {
    const first = sessionHarness()
    await first.tick()
    let release
    const firstStopped = new Promise((r) => (release = r))
    void first.session.stop()
    const second = sessionHarness({ after: firstStopped })
    await second.tick()
    assert.equal(second.hub.starts, 0)
    release()
    await second.tick()
    assert.equal(second.hub.starts, 1)
    // Gói tin gửi cho phiên cũ không tới đâu
    first.hub.send(A)
    assert.equal(first.events.length, 0)
  })

  test('đóng / mở nhiều lần không để lại listener hay hẹn giờ', async () => {
    for (let i = 0; i < 20; i++) {
      const h = sessionHarness()
      await h.tick()
      await h.session.stop()
      assert.equal(h.hub.listenerCount(), 0)
      assert.equal(h.live().length, 0)
    }
  })
})

describe('FE-RT-06/07/08/11 React Query tải lại theo gói tin (query-core thật)', () => {
  // Mô phỏng RealtimeProvider: gói tin -> nhóm -> khoá -> invalidate refetchType 'active'
  const KEYS = {
    'customer.notifications': [['customer-service-requests', 'notifications']],
    'customer.contracts': [['customer-contracts']],
    'manager.afterSales': [['manager-after-sales', 'requests']],
  }
  function setup(role) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const calls = { notifications: 0, contracts: 0, manager: 0 }
    const observe = (queryKey, name, delayMs = 0) => {
      const observer = new QueryObserver(client, {
        queryKey,
        queryFn: async () => {
          calls[name] += 1
          const n = calls[name]
          await new Promise((r) => setTimeout(r, delayMs))
          return n
        },
      })
      const unsubscribe = observer.subscribe(() => {})
      return { observer, unsubscribe }
    }
    const timers = { setTimer: (run, ms) => setTimeout(run, ms), clearTimer: (h) => clearTimeout(h) }
    const batcher = createBatcher(
      (keys) => keys.forEach((queryKey) => void refreshActive(client, queryKey)),
      20,
      timers,
    )
    const dedupe = createDedupe()
    const deliver = (raw) => {
      const e = parseEnvelope(raw)
      if (e && !dedupe.check(e)) batcher.add(familiesFor(role, e).flatMap((f) => KEYS[f] ?? []))
    }
    return { client, calls, observe, deliver }
  }
  const settle = (ms = 80) => new Promise((r) => setTimeout(r, ms))

  test('tạo rồi đọc cùng một thông báo: tải lại danh sách hai lần, số lấy từ REST', async () => {
    const s = setup('customer')
    s.observe(['customer-service-requests', 'notifications'], 'notifications')
    await settle()
    assert.equal(s.calls.notifications, 1)
    s.deliver(A)
    await settle()
    assert.equal(s.calls.notifications, 2)
    s.deliver(B)
    await settle()
    assert.equal(s.calls.notifications, 3)
    s.deliver(B)
    await settle()
    assert.equal(s.calls.notifications, 3, 'gói tin lặp không tải thêm')
  })

  test('500 gói tin dồn dập: chỉ một lượt tải lại mỗi query', async () => {
    const s = setup('customer')
    s.observe(['customer-service-requests', 'notifications'], 'notifications')
    s.observe(['customer-contracts', 'list'], 'contracts')
    await settle()
    for (let i = 0; i < 500; i++) {
      const id = `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`
      s.deliver({ ...A, eventId: id, resourceId: id })
    }
    await settle()
    assert.equal(s.calls.notifications, 2)
    assert.equal(s.calls.contracts, 2)
  })

  test('gói tin tới khi đang tải: dữ liệu cuối là của lần tải bắt đầu sau gói tin', async () => {
    const s = setup('customer')
    const { observer } = s.observe(['customer-service-requests', 'notifications'], 'notifications', 60)
    // Lần tải đầu (n=1) đang chạy thì gói tin tới
    await settle(10)
    s.deliver(A)
    await settle(200)
    assert.equal(observer.getCurrentResult().data, 2)
    assert.equal(s.calls.notifications, 2)
    // Đã có dữ liệu, đang tải lại (n=3) thì gói tin tới: lần cũ bị huỷ, kết quả cuối là lần mới (n=4)
    void observer.refetch()
    await settle(10)
    s.deliver(B)
    await settle(200)
    assert.equal(observer.getCurrentResult().data, 4)
    assert.equal(s.calls.notifications, 4)
  })

  test('đồng bộ lại: bỏ query vừa tải hoặc đang tải sau lúc bắt đầu kết nối, tải lại query cũ hơn', async () => {
    const s = setup('customer')
    s.observe(['customer-contracts', 'list'], 'contracts')
    await settle()
    const since = Date.now()
    await settle(5)
    s.observe(['customer-service-requests', 'notifications'], 'notifications')
    await settle()
    await Promise.all(
      [['customer-contracts'], ['customer-service-requests', 'notifications']].map((k) =>
        resyncActive(s.client, k, since),
      ),
    )
    await settle()
    assert.equal(s.calls.contracts, 2, 'tải trước lúc kết nối: tải lại')
    assert.equal(s.calls.notifications, 1, 'tải sau lúc kết nối: không gọi lần hai')
    // Đang tải thì bỏ qua (kết quả của nó đã mới)
    const { observer } = s.observe(['customer-contracts', 'detail'], 'manager', 60)
    await settle(10)
    await resyncActive(s.client, ['customer-contracts'], Date.now() + 1000)
    await settle(150)
    assert.equal(s.calls.manager, 1)
    assert.equal(observer.getCurrentResult().data, 1)
  })

  test('query không mở thì không gọi; vai trò quản lý không bao giờ gọi danh sách của khách', async () => {
    const s = setup('manager')
    // Có trong cache nhưng không ai xem
    s.client.setQueryData(['customer-service-requests', 'notifications'], 0)
    s.observe(['manager-after-sales', 'requests'], 'manager')
    await settle()
    s.deliver(F)
    s.deliver(A)
    await settle()
    assert.equal(s.calls.manager, 2)
    assert.equal(s.calls.notifications, 0)
  })
})

describe('FE-RT-01/19 gắn kết và phạm vi thay đổi', () => {
  const root = new URL('..', import.meta.url)
  const read = (p) => readFileSync(new URL(p, root), 'utf8')

  test('RealtimeProvider gắn đúng một lần trong AppProviders, bên trong AuthProvider', () => {
    const src = read('src/context/AppProviders.tsx')
    assert.equal(src.match(/<RealtimeProvider>/g)?.length, 1)
    assert.ok(src.indexOf('<AuthProvider>') < src.indexOf('<RealtimeProvider>'))
  })

  test('tắt hoặc chưa đăng nhập thì effect thoát trước khi dựng kết nối', () => {
    const src = read('src/context/RealtimeProvider.tsx')
    const guard = src.indexOf("if (!HUB_URL || status !== 'ready' || !isAuthenticated || !userId || !role) return")
    assert.ok(guard > 0)
    assert.ok(guard < src.indexOf('new HubConnectionBuilder()'))
    assert.ok(src.includes('withCredentials: false'))
    assert.ok(src.includes('LogLevel.None'))
    assert.ok(!/skipNegotiation|HttpTransportType|\.invoke\(|\.send\(/.test(src))
  })

  test('chỉ một nơi dựng HubConnection; không sửa file giao diện đã khoá', () => {
    const files = []
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const p = path.join(dir, name)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.(ts|tsx)$/.test(name)) files.push(p)
      }
    }
    walk(new URL('src', root).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
    const builders = files.filter((f) => readFileSync(f, 'utf8').includes('new HubConnectionBuilder('))
    assert.deepEqual(
      builders.map((f) => path.basename(f)),
      ['RealtimeProvider.tsx'],
    )
    const locked = read('ui-locks.txt')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && !l.startsWith('owner:'))
    // File khoá đã bị chủ sở hữu xoá cùng chức năng (vd. trang thu hồi công nợ, backend a82c8bb) thì bỏ qua
    for (const f of locked)
      if (f.startsWith('src/') && existsSync(new URL(f, root))) assert.ok(!read(f).includes('realtime'), f)
  })
})
