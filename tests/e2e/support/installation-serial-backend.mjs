// Backend GIẢ LẬP cho E2E ghi serial thiết bị lắp đặt (chỉ dùng trong test, không vào bundle). Mô phỏng luật của backend `main`
// 0ff75df (InstallationSerialBatch.cs / SerialBatchRules.Expand, AuthorizedQuantityProblemAsync, kiểm serial khi báo hoàn thành,
// Idempotency-Key, sửa / xoá dòng ghi nhầm, GET /api/staff/equipment): vỏ { isSuccess, traceId, data, error }, mã lỗi, revision,
// quyền theo vai trò. Không thay cho test với backend thật: xem tests/e2e/*.live.e2e.mjs
import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
/** JWT không ký: jwt-decode của web không kiểm chữ ký */
const jwt = (user) =>
  `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({
    sub: user.id,
    role: user.role,
    email: user.email,
    name: user.name,
    exp: Math.floor(Date.now() / 1000) + 3600,
  })}.mock`

export const USERS = {
  tech: { id: 'u-tech-1', role: 'Technician', email: 'ktv.binh@e2e.local', name: 'KTV Bình' },
  otherTech: { id: 'u-tech-2', role: 'Technician', email: 'ktv.khac@e2e.local', name: 'KTV Khác' },
  sales: { id: 'u-sales-1', role: 'Sales', email: 'kinhdoanh@e2e.local', name: 'Kinh doanh Lan' },
  manager: { id: 'u-manager-1', role: 'Manager', email: 'quanly@e2e.local', name: 'Quản lý Hà' },
  customer: { id: 'u-customer-1', role: 'Customer', email: 'khach@e2e.local', name: 'Nguyễn Văn An' },
}

export const PROJECT = 'p-e2e-1'
const CONTRACT = 'c-e2e-1'
const MAX_PER_REQUEST = 500

const PRODUCTS = [
  {
    id: 'prod-panel',
    sku: 'PV-580',
    productType: 'SOLAR_PANEL',
    name: 'Tấm pin Jinko 580W',
    brand: 'Jinko',
    model: 'Tiger Neo 580',
    unit: 'tấm',
    unitPrice: 3_200_000,
    currency: 'VND',
    ratedPowerW: 580,
    warrantyMonth: 144,
    status: 'ACTIVE',
  },
  {
    id: 'prod-inverter',
    sku: 'INV-10K',
    productType: 'INVERTER',
    name: 'Inverter Huawei 10kW',
    brand: 'Huawei',
    model: 'SUN2000-10KTL',
    unit: 'bộ',
    unitPrice: 28_000_000,
    currency: 'VND',
    ratedPowerW: 10_000,
    warrantyMonth: 120,
    status: 'ACTIVE',
  },
]

/** Hợp đồng: 12 tấm pin, 1 inverter */
const CONTRACTED = [
  { productId: 'prod-panel', assetType: 'PANEL', productType: 'SOLAR_PANEL', quantity: 12, line: 1 },
  { productId: 'prod-inverter', assetType: 'INVERTER', productType: 'INVERTER', quantity: 1, line: 2 },
]

export function startInstallationSerialBackend() {
  const users = Object.values(USERS)
  const byId = new Map(users.map((u) => [u.id, u]))
  const requests = []
  const unknown = []
  /** Khoá idempotency đã dùng: key -> { hash, view } */
  const idempotency = new Map()
  const state = {
    status: 'IN_PROGRESS',
    revision: 7,
    /** Lần gửi serial-batch tới: ghi xong rồi cắt kết nối (mất phản hồi) */
    dropNextBatchResponse: false,
    /** Lần gửi serial-batch tới: cắt kết nối trước khi ghi (yêu cầu không tới được backend) */
    loseNextBatch: false,
    assets: [
      // Inverter đã ghi tạm theo số lượng, chưa có serial
      asset({
        assetType: 'INVERTER',
        productId: 'prod-inverter',
        serialNumber: null,
        quantity: 1,
        positionCode: 'Tủ điện',
      }),
    ],
    acceptances: [],
  }
  let address

  function asset({ assetType, productId, serialNumber, quantity = 1, positionCode = null }) {
    const p = PRODUCTS.find((x) => x.id === productId)
    return {
      assetId: randomUUID(),
      assetType,
      productId,
      manufacturer: p.brand,
      model: p.model,
      serialNumber,
      positionCode,
      warrantyMonths: p.warrantyMonth,
      quantity,
      registeredAt: new Date().toISOString(),
    }
  }

  const now = () => new Date().toISOString()
  const origin = () => `http://127.0.0.1:${address.port}`
  const ok = (res, data, status = 200) => send(res, status, { isSuccess: true, traceId: randomUUID(), data })
  const fail = (res, status, code, message, details = null) =>
    send(res, status, { isSuccess: false, traceId: randomUUID(), data: null, error: { code, message, details } })
  function send(res, status, body, headers = {}) {
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
    res.end(JSON.stringify(body))
  }
  const body = (req) =>
    new Promise((resolve) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => resolve(Buffer.concat(chunks)))
    })

  const installed = (type) => state.assets.filter((a) => a.assetType === type).reduce((sum, a) => sum + a.quantity, 0)
  const authorized = (type) => {
    const lines = CONTRACTED.filter((c) => c.assetType === type)
    return lines.length ? Math.floor(lines.reduce((s, c) => s + c.quantity, 0)) : null
  }
  /** AuthorizedQuantityProblemAsync: null khi được ghi thêm `adding` thiết bị loại này */
  function quantityProblem(type, adding) {
    if (type !== 'PANEL' && type !== 'INVERTER') return null
    const limit = authorized(type)
    if (limit === null) return null
    const have = installed(type)
    return have + adding > limit
      ? { [`type:${type}`]: [`Authorized ${limit}, already registered ${have}, requested ${adding}.`] }
      : null
  }

  function techView() {
    return {
      projectId: PROJECT,
      status: state.status,
      myAssignmentStatus: 'ACCEPTED',
      assignmentId: 'as-e2e-1',
      startsAt: '2026-12-09T08:00:00+07:00',
      endsAt: '2026-12-09T17:00:00+07:00',
      zoneName: 'Thủ Đức',
      site: {
        propertySiteId: 'site-e2e-1',
        propertyName: 'Nhà anh An',
        province: 'TP. Hồ Chí Minh',
        district: null,
        ward: 'Phường Linh Trung',
        streetLine: '12 Đường số 5',
        latitude: null,
        longitude: null,
        customerName: USERS.customer.name,
        customerPhone: '0900000000',
      },
      startedAt: '2026-12-09T08:10:00+07:00',
      acceptanceRequestedAt: null,
      completedAt: null,
      currentRound: 1,
      revision: state.revision,
      canStart: false,
      startBlockedReason: null,
      evidence: [{ evidenceId: 'ev-1', fileId: 'f-1', round: 1, caption: 'Mái đã lắp', addedAt: now() }],
      assets: state.assets,
      acceptances: state.acceptances,
      equipment: comparison(),
      requiresPanelAndInverterAssets: true,
    }
  }

  function comparison() {
    const differences = CONTRACTED.map((c) => ({
      productId: c.productId,
      productType: c.productType,
      name: PRODUCTS.find((p) => p.id === c.productId).name,
      contractedQuantity: c.quantity,
      installedQuantity: state.assets.filter((a) => a.productId === c.productId).reduce((s, a) => s + a.quantity, 0),
    })).filter((d) => d.installedQuantity !== d.contractedQuantity)
    return {
      status: 'MATCHES',
      differences,
      fingerprint: 'fp',
      managerApproval: null,
      customerApproval: null,
    }
  }

  function contractedView(forStaff = false) {
    return {
      projectId: PROJECT,
      contractId: CONTRACT,
      contractNumber: 'HD-E2E-0001',
      quotationId: 'q-e2e-1',
      quotationVersion: 2,
      quoteNumber: 'BG-E2E-0001',
      projectStatus: state.status,
      revision: state.revision,
      canModifyAssets: !forStaff && state.status === 'IN_PROGRESS',
      modifyBlockedReason: forStaff ? 'FORBIDDEN' : null,
      items: CONTRACTED.map((c) => {
        const p = PRODUCTS.find((x) => x.id === c.productId)
        const have = state.assets.filter((a) => a.productId === c.productId).reduce((s, a) => s + a.quantity, 0)
        return {
          lineNumbers: [c.line],
          productId: c.productId,
          sku: p.sku,
          name: p.name,
          brand: p.brand,
          model: p.model,
          productType: c.productType,
          assetType: c.assetType,
          unit: p.unit,
          contractedQuantity: c.quantity,
          installedQuantity: have,
          remainingQuantity: Math.max(c.quantity - have, 0),
          excessQuantity: Math.max(have - c.quantity, 0),
          warrantyMonths: p.warrantyMonth,
          inCatalog: true,
          registrable: true,
          registrationLimitation: null,
          approvalRelevant: true,
          trackingKind: 'EQUIPMENT',
          actualQuantity: null,
          quantityDifference: have - c.quantity,
          materialUsageId: null,
          actualRecordedAt: null,
        }
      }),
      uncontracted: [],
      excludedLines: [],
      comparison: comparison(),
      uncontractedMaterials: [],
    }
  }

  const SERIAL_AFFIX = /^[A-Za-z0-9\-_/.]*$/
  /** SerialBatchRules.Expand: danh sách hoặc dãy, chuẩn hoá, tối đa 500, không lặp */
  function expand(json) {
    const hasList = Array.isArray(json.serialNumbers)
    const hasRange = json.range != null
    if (hasList === hasRange) return { errors: { serialNumbers: ['Give either serialNumbers or range.'] } }
    let serials
    if (hasList) {
      if (json.serialNumbers.length === 0) return { errors: { serialNumbers: ['At least one serial.'] } }
      if (json.serialNumbers.length > MAX_PER_REQUEST)
        return { errors: { serialNumbers: [`At most ${MAX_PER_REQUEST}.`] } }
      serials = json.serialNumbers.map((s) =>
        String(s ?? '')
          .trim()
          .toUpperCase(),
      )
    } else {
      const r = json.range
      const prefix = String(r.prefix ?? '').trim()
      const suffix = String(r.suffix ?? '').trim()
      const start = String(r.start ?? '').trim()
      const end = String(r.end ?? '').trim()
      const errors = {}
      if (prefix.length > 40 || !SERIAL_AFFIX.test(prefix)) errors['range.prefix'] = ['Invalid prefix.']
      if (suffix.length > 40 || !SERIAL_AFFIX.test(suffix)) errors['range.suffix'] = ['Invalid suffix.']
      if (!/^[0-9]{1,18}$/.test(start)) errors['range.start'] = ['1-18 digits.']
      if (!/^[0-9]{1,18}$/.test(end) || end.length !== start.length) errors['range.end'] = ['Same number of digits.']
      if (Object.keys(errors).length) return { errors }
      const a = BigInt(start)
      const b = BigInt(end)
      if (b < a) return { errors: { 'range.end': ['End before start.'] } }
      if (b - a + 1n > BigInt(MAX_PER_REQUEST)) return { errors: { range: [`At most ${MAX_PER_REQUEST}.`] } }
      serials = []
      for (let n = a; n <= b; n++)
        serials.push(`${prefix}${n.toString().padStart(start.length, '0')}${suffix}`.toUpperCase())
    }
    const errors = {}
    const seen = new Set()
    serials.forEach((s, i) => {
      if (!s || s.length > 100 || seen.has(s)) errors[`serialNumbers[${i}]`] = ['Empty, too long or repeated.']
      seen.add(s)
    })
    return Object.keys(errors).length ? { errors } : { serials }
  }

  function caller(req) {
    const header = req.headers.authorization ?? ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : null
    if (!token) return null
    try {
      const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())
      return byId.get(payload.sub) ?? null
    } catch {
      return null
    }
  }

  async function mockRoute(req, res, url) {
    const name = url.pathname.replace('/__mock/', '')
    if (name === 'drop-next-batch') state.dropNextBatchResponse = true
    else if (name === 'lose-next-batch') state.loseNextBatch = true
    // Một tấm pin có serial thành lô 1 tấm chưa serial mà KHÔNG đổi revision (dữ liệu cũ / luật client không tự thấy): tổng số
    // không đổi nên báo hoàn thành qua được bước revision và số lượng, dừng ở bước serial (nhánh phòng thủ của client)
    else if (name === 'hidden-lot') {
      const replaced = state.assets.findLast((a) => a.assetType === 'PANEL' && a.serialNumber)
      state.assets = state.assets.filter((a) => a !== replaced)
      const lot = asset({ assetType: 'PANEL', productId: 'prod-panel', serialNumber: null, quantity: 1 })
      state.assets.push(lot)
      return send(res, 200, { assetId: lot.assetId })
    } else if (name === 'state') return send(res, 200, { ...state, idempotencyKeys: [...idempotency.keys()] })
    else return send(res, 404, {})
    return send(res, 200, { ok: true })
  }

  async function apiRoute(req, res, url) {
    const path = url.pathname.replace(/^\/api/, '')
    const raw = req.method === 'GET' || req.method === 'DELETE' ? Buffer.alloc(0) : await body(req)
    const json = raw.length ? JSON.parse(raw.toString() || '{}') : {}
    requests.push({
      method: req.method,
      path,
      query: Object.fromEntries(url.searchParams),
      key: req.headers['idempotency-key'] ?? null,
      body: json,
    })

    if (path === '/auth/refresh' && req.method === 'POST') {
      const user = byId.get(String(json.refreshToken ?? '').replace(/^rt:/, ''))
      if (!user) return fail(res, 401, 'AUTH_REFRESH_TOKEN_INVALID', 'invalid')
      return ok(res, {
        accessToken: jwt(user),
        accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
        refreshToken: `rt:${user.id}`,
        refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        tokenType: 'Bearer',
        userId: user.id,
      })
    }
    if (path === '/auth/logout') return ok(res, true)

    const user = caller(req)
    if (!user) return fail(res, 401, 'AUTH_UNAUTHORIZED', 'Not signed in.')
    const role = user.role

    if (path === '/products' && req.method === 'GET')
      return ok(res, { items: PRODUCTS, page: 1, pageSize: 100, totalItems: PRODUCTS.length, totalPages: 1 })

    // ---- Tra cứu thiết bị (StaffEquipmentController): Technician, Sales, Manager, Admin; chỉ đọc
    if (path === '/staff/equipment' && req.method === 'GET') {
      if (!['Technician', 'Sales', 'Manager', 'Admin'].includes(role)) return fail(res, 403, 'FORBIDDEN', 'Forbidden.')
      const q = Object.fromEntries(url.searchParams)
      const serial = (q.serial ?? '').trim().slice(0, 100)
      if (serial && serial.length < 3)
        return fail(res, 400, 'AFTER_SALES_VALIDATION_FAILED', 'One or more fields are invalid.', {
          serial: ['3 chars.'],
        })
      if (!serial && !q.projectId && !q.contractId && !q.customerUserId && !q.propertySiteId && !q.requestId)
        return fail(res, 400, 'AFTER_SALES_VALIDATION_FAILED', 'One or more fields are invalid.', {
          filter: ['One criterion.'],
        })
      const page = Number(q.page ?? 1)
      const pageSize = Number(q.pageSize ?? 20)
      if (pageSize < 1 || pageSize > 100)
        return fail(res, 400, 'VALIDATION_FAILED', 'One or more fields are invalid.', { pageSize: ['1-100'] })
      const rows = state.assets.filter(
        (a) =>
          (!serial || (a.serialNumber ?? '').toUpperCase().includes(serial.toUpperCase())) &&
          (!q.assetType || a.assetType === q.assetType.toUpperCase()) &&
          (!q.projectId || q.projectId === PROJECT) &&
          (!q.contractId || q.contractId === CONTRACT),
      )
      const items = rows.slice((page - 1) * pageSize, page * pageSize).map((a) => ({
        ...a,
        productName: PRODUCTS.find((p) => p.id === a.productId)?.name ?? null,
        projectId: PROJECT,
        contractId: CONTRACT,
        contractNumber: 'HD-E2E-0001',
        customerUserId: USERS.customer.id,
        customerName: USERS.customer.name,
        propertySiteId: 'site-e2e-1',
        handoverAt: null,
        warrantySource: 'CATALOG_PRODUCT',
        warrantyStartsAt: null,
        warrantyEndsAt: null,
        status: 'PENDING_ACCEPTANCE',
        offSiteStatus: null,
        replacesAssetId: null,
        replacedByAssetId: null,
        serviceRequestId: null,
      }))
      return ok(res, {
        items,
        page,
        pageSize,
        totalItems: rows.length,
        totalPages: Math.max(1, Math.ceil(rows.length / pageSize)),
      })
    }

    // ---- Công trình của kỹ thuật viên phụ trách
    const base = `/technicians/me/installation-projects/${PROJECT}`
    if (path.startsWith(base)) {
      if (role !== 'Technician') return fail(res, 403, 'FORBIDDEN', 'Forbidden.')
      if (user.id !== USERS.tech.id) return fail(res, 404, 'INSTALLATION_NOT_FOUND', 'Not found.')
      const rest = path.slice(base.length)
      const editable = state.status === 'IN_PROGRESS'

      if (rest === '' && req.method === 'GET') return ok(res, techView())
      if (rest === '/contracted-equipment' && req.method === 'GET') return ok(res, contractedView())
      if (rest === '/evidence' && req.method === 'GET') return ok(res, [])

      if (rest === '/assets/serial-batch' && req.method === 'POST') {
        if (!editable) return fail(res, 409, 'INSTALLATION_INVALID_STATUS', 'Not in progress.')
        if (state.loseNextBatch) {
          state.loseNextBatch = false
          return req.socket.destroy()
        }
        const key = req.headers['idempotency-key'] ?? null
        const hash = createHash('sha256').update(JSON.stringify(json)).digest('hex')
        if (key && idempotency.has(key)) {
          const saved = idempotency.get(key)
          if (saved.hash !== hash) return fail(res, 409, 'INSTALLATION_IDEMPOTENCY_KEY_REUSED', 'Key reused.')
          return ok(res, saved.view)
        }
        const type = String(json.assetType ?? '').toUpperCase()
        const product = PRODUCTS.find((p) => p.id === json.productId)
        if (!product)
          return fail(res, 400, 'INSTALLATION_ASSET_PRODUCT_VALIDATION_FAILED', 'Product.', { productId: ['Unknown.'] })
        const result = expand(json)
        if (result.errors)
          return fail(
            res,
            400,
            'INSTALLATION_SERIAL_BATCH_VALIDATION_FAILED',
            'One or more fields are invalid.',
            result.errors,
          )
        const problem = quantityProblem(type, result.serials.length)
        if (problem) return fail(res, 409, 'INSTALLATION_ASSET_QUANTITY_EXCEEDED', 'Quantity exceeded.', problem)
        const taken = result.serials.find((s) =>
          state.assets.some((a) => a.serialNumber === s && a.manufacturer === product.brand),
        )
        if (taken)
          return fail(
            res,
            409,
            'INSTALLATION_DUPLICATE_SERIAL',
            `Serial ${taken} from ${product.brand} is already registered.`,
          )
        const position = String(json.positionCode ?? '').trim() || null
        for (const s of result.serials)
          state.assets.push(asset({ assetType: type, productId: product.id, serialNumber: s, positionCode: position }))
        state.revision++
        const view = techView()
        if (key) idempotency.set(key, { hash, view })
        if (state.dropNextBatchResponse) {
          state.dropNextBatchResponse = false
          return req.socket.destroy()
        }
        return ok(res, view)
      }

      if (rest === '/assets' && req.method === 'POST') {
        if (!editable) return fail(res, 409, 'INSTALLATION_INVALID_STATUS', 'Not in progress.')
        const list = json.assets ?? []
        for (const type of ['PANEL', 'INVERTER']) {
          const adding = list.filter((a) => a.assetType === type).reduce((s, a) => s + (a.quantity ?? 1), 0)
          const problem = adding ? quantityProblem(type, adding) : null
          if (problem) return fail(res, 409, 'INSTALLATION_ASSET_QUANTITY_EXCEEDED', 'Quantity exceeded.', problem)
        }
        for (const a of list) {
          const serial = a.serialNumber ? String(a.serialNumber).trim().toUpperCase() : null
          state.assets.push(
            asset({
              assetType: a.assetType,
              productId: a.productId,
              serialNumber: serial,
              quantity: a.quantity ?? 1,
              positionCode: a.positionCode ?? null,
            }),
          )
        }
        state.revision++
        return ok(res, techView())
      }

      const m = rest.match(/^\/assets\/([^/]+)$/)
      if (m) {
        const target = state.assets.find((a) => a.assetId === m[1])
        if (!target) return fail(res, 404, 'INSTALLATION_ASSET_NOT_FOUND', 'Not found.')
        const revision = Number(req.method === 'DELETE' ? url.searchParams.get('revision') : json.revision)
        if (revision !== state.revision) return fail(res, 409, 'INSTALLATION_STALE_REVISION', 'Stale revision.')
        if (req.method === 'DELETE') {
          if (!url.searchParams.get('reason'))
            return fail(res, 400, 'VALIDATION_FAILED', 'Reason.', { reason: ['Required.'] })
          state.assets = state.assets.filter((a) => a !== target)
          state.revision++
          return ok(res, techView())
        }
        if (req.method === 'PUT') {
          const quantity = json.quantity ?? target.quantity
          const delta = quantity - target.quantity
          const problem = delta > 0 ? quantityProblem(target.assetType, delta) : null
          if (problem) return fail(res, 409, 'INSTALLATION_ASSET_QUANTITY_EXCEEDED', 'Quantity exceeded.', problem)
          Object.assign(target, {
            quantity,
            serialNumber: json.serialNumber ? String(json.serialNumber).trim().toUpperCase() : null,
            positionCode: json.positionCode ?? null,
          })
          state.revision++
          return ok(res, techView())
        }
      }

      if (rest === '/completion-report' && req.method === 'POST') {
        if (!editable) return fail(res, 409, 'INSTALLATION_INVALID_STATUS', 'Not in progress.')
        if (Number(json.expectedRevision) !== state.revision)
          return fail(res, 409, 'INSTALLATION_STALE_REVISION', 'Stale revision.')
        for (const type of ['PANEL', 'INVERTER']) {
          const limit = authorized(type)
          if (limit !== null && installed(type) > limit)
            return fail(res, 409, 'INSTALLATION_ASSET_QUANTITY_EXCEEDED', 'Over.', {
              [`type:${type}`]: [`Authorized ${limit}, registered ${installed(type)}.`],
            })
        }
        const unidentified = state.assets
          .filter((a) => (a.assetType === 'PANEL' || a.assetType === 'INVERTER') && !a.serialNumber)
          .map((a) => ({ assetId: a.assetId, assetType: a.assetType, quantity: a.quantity }))
        if (unidentified.length)
          return fail(res, 409, 'INSTALLATION_SERIALS_REQUIRED', 'Every panel and inverter needs its own serial.', {
            unidentified,
          })
        state.status = 'PENDING_CUSTOMER_ACCEPTANCE'
        state.acceptances.push({
          round: 1,
          requestedAt: now(),
          completionReport: json.completionReport,
          decision: 'PENDING',
          decidedAt: null,
          customerNote: null,
        })
        state.revision++
        return ok(res, { ...techView(), acceptanceRequestedAt: now() })
      }
    }

    unknown.push(`${req.method} ${path}`)
    return fail(res, 404, 'MOCK_NOT_FOUND', `No mock for ${req.method} ${path}`)
  }

  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://mock')
    const route = url.pathname.startsWith('/__mock/') ? mockRoute : url.pathname.startsWith('/api/') ? apiRoute : null
    if (!route) return send(res, 404, {})
    route(req, res, url).catch((error) => {
      res.writeHead(500, { 'Content-Type': 'text/plain' })
      res.end(String(error?.stack ?? error))
    })
  })

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      address = server.address()
      resolve({
        url: origin(),
        requests,
        unknown,
        state,
        control: (name) => fetch(`${origin()}/__mock/${name}`).then((r) => r.json()),
        close: () => new Promise((done) => server.close(done)),
      })
    })
  })
}
