// Backend GIẢ LẬP cho E2E khảo sát rút gọn của lần mua thiết bị thay thế (chỉ dùng trong test, không vào bundle). Mô phỏng luật của
// backend 75ce204 (OnSiteSurveyReplacementCompatibility.cs): GET replacement-basis, POST replacement-compatibility (đủ ba tiêu chí, ảnh
// đã xác minh, có thay đổi hay biên bản gốc không dùng được thì 409 ONSITE_SURVEY_REASSESSMENT_REQUIRED và không ghi gì; gọi lại sau khi
// đã xác nhận trả đúng biên bản đó), POST start của khảo sát đầy đủ trên cùng lịch, giỏ báo giá trống. Vỏ { isSuccess, traceId, data,
// error }. Không thay cho kiểm với backend thật
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const jwt = (user) =>
  `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({
    sub: user.id,
    role: user.role,
    email: user.email,
    name: user.name,
    exp: Math.floor(Date.now() / 1000) + 3600,
  })}.mock`

export const TECH = { id: 'u-tech-1', role: 'Technician', email: 'ktv.binh@e2e.local', name: 'KTV Bình' }
export const APPOINTMENT = '7a1d0c55-0000-4000-8000-000000000001'
export const SURVEY_REQUEST = '7a1d0c55-0000-4000-8000-0000000000aa'

const ORIGINAL_DATA = {
  roofType: 'Mái tôn dốc hai mặt',
  roofMaterial: 'Tôn',
  roofLengthM: 12,
  roofWidthM: 8,
  usableAreaM2: 80,
  tiltDegree: 15,
  azimuthDegree: 180,
  roofCondition: 'GOOD',
  electricalCabinetNotes: 'Tủ điện tầng 1, 1 pha',
  electricalConnectionNotes: 'Đấu vào aptomat tổng 63 A',
  installationFeasibility: 'FEASIBLE',
  proposedInverterLocation: 'Tường hông nhà xe',
  proposedPanelLayoutNotes: '2 dãy 6 tấm',
  measuredLatitude: 10.77,
  measuredLongitude: 106.7,
  notes: null,
  obstacles: [],
  billOfMaterials: null,
  structuralSuitability: 'SUITABLE',
  structuralAssessmentNotes: null,
  electricalSuitability: 'SUITABLE',
  safetyRequirements: null,
  feasibilityReasons: null,
  fireSafetySuitability: 'SUITABLE',
}

function job(state) {
  return {
    appointmentId: APPOINTMENT,
    appointmentType: 'PRE_SURVEY',
    startsAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    endsAt: new Date(Date.now() + 50 * 60_000).toISOString(),
    status: state.appointmentStatus,
    assignmentSource: 'SELF_ACCEPTED',
    assignedAt: new Date(Date.now() - 15 * 60_000).toISOString(),
    acceptedAt: new Date(Date.now() - 15 * 60_000).toISOString(),
    customerNote: null,
    surveyRequestId: SURVEY_REQUEST,
    revision: 1,
    customer: { fullName: 'Nguyễn Văn An', phone: '0900000001', email: 'khach@e2e.local' },
    property: {
      propertySiteId: 'site-1',
      name: 'Nhà anh An',
      province: 'TP Hồ Chí Minh',
      district: null,
      ward: 'Phường Bến Thành',
      streetLine: '1 Lê Lợi',
      latitude: null,
      longitude: null,
      installationSurfaceType: 'ROOFTOP',
      surfaceMaterial: 'Tôn',
    },
    preSurvey: {
      preSurveyId: null,
      totalAreaM2: null,
      usableAreaM2: null,
      surfaceLengthM: null,
      surfaceWidthM: null,
      surfaceTiltDegree: null,
      surfaceAzimuthDegree: null,
      hasObstruction: null,
      obstacleCount: 0,
    },
    selectedSimulation: null,
    simulationDetailPath: null,
    isOverdue: false,
    source: 'REPLACEMENT_PURCHASE',
    onSiteContact: null,
  }
}

function surveyView(state) {
  const r = state.report
  return {
    reportId: r.reportId,
    surveyRequestId: SURVEY_REQUEST,
    appointmentId: APPOINTMENT,
    technicianUserId: TECH.id,
    status: r.status,
    version: r.status === 'COMPLETED' ? 1 : 0,
    revision: r.revision,
    startedAt: r.startedAt,
    completedAt: r.completedAt,
    data: r.data,
    obstacles: [],
    attachments: r.attachments,
    amendments: [],
    updatedAt: new Date().toISOString(),
  }
}

/**
 * `originalUsable` false: biên bản gốc không dùng lại được (ORIGINAL_SURVEY_INCOMPLETE). `rejectNext`: lần xác nhận tới trả 409
 * REASSESSMENT_REQUIRED với lý do đã đặt (mô phỏng backend phát hiện thay đổi), không ghi gì
 */
export function startReplacementSurveyBackend({ originalUsable = true } = {}) {
  const requests = []
  const unknown = []
  const files = new Map()
  const state = { appointmentStatus: 'ACCEPTED', report: null, confirmed: false, rejectNext: null }

  const send = (res, status, payload) => {
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(payload))
  }
  const ok = (res, data) => send(res, 200, { isSuccess: true, traceId: randomUUID(), data, error: null })
  const fail = (res, status, code, message, details) =>
    send(res, status, {
      isSuccess: false,
      traceId: randomUUID(),
      data: null,
      error: { code, message, details: details ?? null, fieldErrors: null },
    })
  const body = (req) =>
    new Promise((resolve) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => resolve(Buffer.concat(chunks)))
    })

  const basis = () => ({
    surveyRequestId: SURVEY_REQUEST,
    appointmentId: APPOINTMENT,
    originalAssetId: 'asset-panel-7',
    originalSerialNumber: 'PAN-2026-007',
    canConfirm: originalUsable && state.report?.status !== 'COMPLETED',
    reassessmentReasons: originalUsable ? [] : ['ORIGINAL_SURVEY_INCOMPLETE'],
    originalSurveyRequestId: 'orig-sr-1',
    originalReportId: 'orig-report-1',
    originalVersion: 2,
    originalCompletedAt: '2026-10-02T03:00:00Z',
    originalData: ORIGINAL_DATA,
    originalObstacles: [{ kind: 'TREE_SHADE', description: 'Cây xoài góc đông', heightM: 4, areaM2: null }],
    purchaseSurveyStatus: state.report?.status ?? null,
    confirmed: state.confirmed,
  })

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    // Kho tệp giả: trình duyệt PUT thẳng tới đây (khác nguồn với Vite) nên cần CORS như kho thật
    if (url.pathname.startsWith('/__storage/')) {
      const cors = {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'PUT, OPTIONS',
        'access-control-allow-headers': '*',
      }
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors)
        return res.end()
      }
      await body(req)
      res.writeHead(200, cors)
      return res.end()
    }
    if (!url.pathname.startsWith('/api/')) return send(res, 404, {})
    const path = url.pathname.replace(/^\/api/, '')
    const raw = req.method === 'GET' ? Buffer.alloc(0) : await body(req)
    const json = raw.length ? JSON.parse(raw.toString() || '{}') : {}
    requests.push({ method: req.method, path, body: json })

    if (path === '/auth/refresh' && req.method === 'POST') {
      if (String(json.refreshToken ?? '') !== `rt:${TECH.id}`) return fail(res, 401, 'AUTH_REFRESH_TOKEN_INVALID', 'x')
      return ok(res, {
        accessToken: jwt(TECH),
        accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
        refreshToken: `rt:${TECH.id}`,
        refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        tokenType: 'Bearer',
        userId: TECH.id,
      })
    }

    const base = `/technicians/me/appointments/${APPOINTMENT}`
    if (path === base && req.method === 'GET') return ok(res, job(state))
    if (path === `${base}/onsite-survey` && req.method === 'GET')
      return ok(res, state.report ? surveyView(state) : null)
    if (path === `${base}/onsite-survey/pre-survey-estimate`)
      return fail(res, 404, 'PRE_SURVEY_ESTIMATE_NOT_FOUND', 'none')
    if (path === `${base}/onsite-survey/replacement-basis` && req.method === 'GET') return ok(res, basis())
    if (path === `${base}/onsite-survey/start` && req.method === 'POST') {
      state.report ??= {
        reportId: randomUUID(),
        status: 'IN_PROGRESS',
        revision: 1,
        startedAt: new Date().toISOString(),
        completedAt: null,
        data: { ...ORIGINAL_DATA, roofType: null, installationFeasibility: null },
        attachments: [],
      }
      return ok(res, surveyView(state))
    }
    if (path === `${base}/onsite-survey/replacement-compatibility` && req.method === 'POST') {
      if (state.confirmed) return ok(res, surveyView(state))
      if (state.report?.status === 'COMPLETED')
        return fail(res, 409, 'ONSITE_SURVEY_ALREADY_COMPLETED', 'Completed by the full survey.')
      const criteria = ['fireSafetySuitability', 'structuralSuitability', 'electricalSuitability']
      if (!Array.isArray(json.changesRequired) || criteria.some((k) => !['SUITABLE', 'NOT_SUITABLE'].includes(json[k])))
        return fail(res, 400, 'VALIDATION_FAILED', 'One or more fields are invalid.')
      const reasons = [
        ...(originalUsable ? [] : ['ORIGINAL_SURVEY_INCOMPLETE']),
        ...json.changesRequired.map((c) => `${c}_CHANGE_REQUIRED`),
        ...(state.rejectNext ?? []),
      ]
      state.rejectNext = null
      if (reasons.length > 0)
        return fail(res, 409, 'ONSITE_SURVEY_REASSESSMENT_REQUIRED', 'Full survey needed.', {
          reasons,
          originalSurveyRequestId: 'orig-sr-1',
          originalReportId: 'orig-report-1',
          missing: [],
        })
      if (state.report && json.revision !== state.report.revision)
        return fail(res, 409, 'ONSITE_SURVEY_STALE_REVISION', 'Stale.')
      const evidence = json.evidenceFileId ? files.get(json.evidenceFileId) : null
      if (json.evidenceFileId && !evidence) return fail(res, 404, 'FILE_NOT_FOUND', 'No file.')
      if (!evidence && !(state.report?.attachments.length > 0))
        return fail(res, 409, 'ONSITE_SURVEY_EVIDENCE_REQUIRED', 'Photo needed.')
      const notFeasible = criteria.some((k) => json[k] === 'NOT_SUITABLE')
      const now = new Date().toISOString()
      state.report = {
        reportId: state.report?.reportId ?? randomUUID(),
        status: 'COMPLETED',
        revision: (state.report?.revision ?? 0) + 1,
        startedAt: state.report?.startedAt ?? now,
        completedAt: now,
        data: {
          ...ORIGINAL_DATA,
          fireSafetySuitability: json.fireSafetySuitability,
          structuralSuitability: json.structuralSuitability,
          electricalSuitability: json.electricalSuitability,
          installationFeasibility: notFeasible ? 'NOT_FEASIBLE' : 'FEASIBLE',
          feasibilityReasons: notFeasible ? json.feasibilityReasons : null,
          billOfMaterials: null,
          notes: 'Khảo sát kế thừa cho thiết bị thay thế PAN-2026-007',
        },
        attachments: [
          ...(state.report?.attachments ?? []),
          ...(evidence
            ? [
                {
                  attachmentId: randomUUID(),
                  fileId: json.evidenceFileId,
                  category: json.evidenceCategory ?? 'SITE',
                  caption: 'Vị trí lắp thiết bị thay thế',
                  addedAt: now,
                  amendmentId: null,
                },
              ]
            : []),
        ],
      }
      state.confirmed = true
      state.appointmentStatus = 'COMPLETED'
      return ok(res, surveyView(state))
    }
    if (path === `/technician/survey-requests/${SURVEY_REQUEST}/quotations` && req.method === 'GET') return ok(res, [])

    if (path === '/files/presigned-upload' && req.method === 'POST') {
      const objectKey = `onsite/${randomUUID()}`
      return ok(res, {
        bucket: 'mock',
        objectKey,
        uploadUrl: `http://127.0.0.1:${server.address().port}/__storage/${objectKey}`,
        method: 'PUT',
        headers: { 'content-type': json.contentType },
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
      })
    }
    if (path === '/files' && req.method === 'POST') {
      const fileId = randomUUID()
      files.set(fileId, json)
      return ok(res, {
        fileId,
        purpose: json.purpose,
        status: 'VERIFIED',
        fileName: json.fileName,
        rejectionReason: null,
      })
    }

    unknown.push(`${req.method} ${path}`)
    return fail(res, 404, 'NOT_FOUND', 'Mock does not serve this path.')
  })

  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        requests,
        unknown,
        state,
        close: () => new Promise((done) => server.close(done)),
      }),
    ),
  )
}
