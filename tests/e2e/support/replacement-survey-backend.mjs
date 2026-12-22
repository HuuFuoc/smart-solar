// Backend GIẢ LẬP cho E2E mua thiết bị thay thế không khảo sát lại (chỉ dùng trong test, không vào bundle). Mô phỏng luật của backend
// dc7dc5a (ReplacementSurveyReuse.cs, OnSiteReplacementPurchase.cs, OnSiteSurveyReplacementCompatibility.cs):
// - lần mua mới mở từ buổi kiểm tra đã báo cáo: `changesRequired` bắt buộc (thiếu thì 400 AFTER_SALES_VALIDATION_FAILED); có thay đổi
//   hoặc biên bản gốc không dùng được thì 409 AFTER_SALES_REPLACEMENT_SURVEY_REQUIRED và không mở gì; thành công thì appointmentId null,
//   yêu cầu khảo sát Completed, biên bản kế thừa; gọi lại trả lần mua đang mở (created false)
// - lần mua cũ còn chờ lịch (awaitsSurvey): POST replacement-compatibility chỉ cần `changesRequired: []`; thành công thì lịch CANCELLED
//   (SURVEY_REUSED), biên bản kế thừa, cơ sở dùng lại trả ONSITE_APPOINTMENT_NOT_FOUND; gọi lại trả đúng biên bản đó
// - giỏ báo giá trống theo mã yêu cầu khảo sát. Vỏ { isSuccess, traceId, data, error }. Không thay cho kiểm với backend thật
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
/** Lịch khảo sát của lần mua cũ (mở trước dc7dc5a), còn chờ khảo sát */
export const APPOINTMENT = '7a1d0c55-0000-4000-8000-000000000001'
export const SURVEY_REQUEST = '7a1d0c55-0000-4000-8000-0000000000aa'
/** Buổi kiểm tra đã gửi kết quả, không ở lại công trình; thiết bị hư mời mua thiết bị thay thế */
export const VISIT = '7a1d0c55-0000-4000-8000-0000000000b1'
export const ASSET = '7a1d0c55-0000-4000-8000-0000000000c1'
export const ITEM = '7a1d0c55-0000-4000-8000-0000000000d1'
/** Yêu cầu khảo sát của lần mua mới, mở khi bấm */
export const NEW_SURVEY_REQUEST = '7a1d0c55-0000-4000-8000-0000000000ee'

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
    appointmentId: r.reusedFromReportId ? null : APPOINTMENT,
    reusedFromReportId: r.reusedFromReportId ?? null,
    reusedFromVersion: r.reusedFromVersion ?? null,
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

function visitView(state) {
  const now = Date.now()
  return {
    visitId: VISIT,
    requestId: 'req-1',
    requestNumber: 'HM-2612-001',
    requestKind: 'FAULT',
    purpose: 'INSPECTION',
    status: 'REPORTED',
    assignmentStatus: 'COMPLETED',
    startsAt: new Date(now - 3 * 3600_000).toISOString(),
    endsAt: new Date(now - 2 * 3600_000).toISOString(),
    customerConfirmationRequired: false,
    customerConfirmedAt: null,
    siteAddress: '1 Lê Lợi, Phường Bến Thành, TP Hồ Chí Minh',
    description: 'Tấm pin vỡ kính sau bão',
    items: [
      {
        itemId: ITEM,
        assetId: ASSET,
        description: 'Thay tấm pin vỡ kính',
        diagnosis: 'Kính vỡ, không phát điện',
        requiredParts: null,
        coverage: 'CHARGEABLE',
        coverageReason: null,
        status: state.purchase ? 'DONE' : 'OPEN',
        isSupplementary: false,
        quotationId: null,
        workResult: state.purchase
          ? `Not repaired: the customer buys a replacement device under a new contract (purchase survey request ${NEW_SURVEY_REQUEST})`
          : null,
        partsUsed: null,
        coveredRemedies: [],
        payableRemedies: ['REPLACEMENT'],
        entitlementOutcome: 'DECIDED',
      },
    ],
    assets: [],
    waitingOnSite: false,
    evidence: [
      {
        evidenceId: 'ev-1',
        visitId: VISIT,
        fileId: 'f-1',
        caption: null,
        addedAt: new Date(now - 2.5 * 3600_000).toISOString(),
      },
    ],
  }
}

function purchaseFact(state) {
  const p = state.purchase
  return {
    surveyRequestId: NEW_SURVEY_REQUEST,
    pickupItemId: null,
    serviceRequestId: 'req-1',
    surveyRequestStatus: 'Completed',
    appointmentId: null,
    appointmentTechnicianUserId: null,
    appointmentStatus: null,
    quotationId: null,
    quotationStatus: null,
    contractId: null,
    contractNumber: null,
    contractStatus: null,
    openedAt: p.openedAt,
    assetId: ASSET,
    serviceItemId: ITEM,
    isOpen: true,
    surveyReportId: 'new-report-1',
    surveyReportStatus: 'COMPLETED',
    awaitsSurvey: false,
  }
}

function damagedDevice(state) {
  return {
    assetId: ASSET,
    assetType: 'PANEL',
    manufacturer: 'JA Solar',
    model: 'JAM72S30',
    serialNumber: 'PAN-2026-007',
    status: 'ACTIVE',
    nonOperationalSince: '2026-12-20T02:00:00Z',
    nonOperationalReason: 'Damaged (HM-2612-001): kính vỡ; cause: cành cây rơi trong bão',
    itemId: state.purchase ? null : ITEM,
    faultCode: null,
    diagnosisState: 'CLASSIFIED',
    repairMethod: 'REPLACEMENT',
    coverage: 'CHARGEABLE',
    itemStatus: state.purchase ? 'DONE' : 'OPEN',
    replacementEligibilityResult: 'NOT_ELIGIBLE',
    nextAction: state.purchase ? 'CONTINUE_PURCHASE' : 'OFFER_REPLACEMENT_PURCHASE',
    purchaseBlockerCode: null,
    purchaseBlocker: null,
    replacementPurchase: state.purchase ? purchaseFact(state) : null,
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
  const state = {
    appointmentStatus: 'ACCEPTED',
    report: null,
    confirmed: false,
    rejectNext: null,
    purchase: null,
    // Lần mở mua tới trả 409 cần khảo sát mới với lý do này (mô phỏng biên bản gốc không dùng được)
    surveyRequiredNext: null,
  }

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
    // Lịch đã đóng vì dùng biên bản gốc: chi tiết lịch vẫn đọc được, các lệnh khảo sát trên lịch thì không (lịch không còn hiệu lực)
    const closed = state.appointmentStatus === 'CANCELLED'
    if (path === base && req.method === 'GET') return ok(res, job(state))
    if (closed && path.startsWith(`${base}/onsite-survey`) && !path.endsWith('/replacement-compatibility'))
      return fail(res, 404, 'ONSITE_APPOINTMENT_NOT_FOUND', 'Appointment was not found.')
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
      // Gọi lại sau khi đã dùng biên bản gốc: trả đúng biên bản đó (idempotent)
      if (state.confirmed) return ok(res, surveyView(state))
      if (state.report?.status === 'COMPLETED')
        return fail(res, 409, 'ONSITE_SURVEY_ALREADY_COMPLETED', 'Completed by the full survey.')
      if (!Array.isArray(json.changesRequired))
        return fail(res, 400, 'VALIDATION_FAILED', 'One or more fields are invalid.', null)
      const criteria = ['fireSafetySuitability', 'structuralSuitability', 'electricalSuitability']
      const reasons = [
        ...(originalUsable ? [] : ['ORIGINAL_SURVEY_INCOMPLETE']),
        ...json.changesRequired.map((c) => `${String(c).toUpperCase()}_CHANGE_REQUIRED`),
        ...(criteria.some((k) => json[k] != null && json[k] !== 'SUITABLE') ? ['CRITERION_NOT_SUITABLE'] : []),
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
      const now = new Date().toISOString()
      state.report = {
        reportId: state.report?.reportId ?? randomUUID(),
        status: 'COMPLETED',
        revision: (state.report?.revision ?? 0) + 1,
        startedAt: state.report?.startedAt ?? now,
        completedAt: now,
        reusedFromReportId: 'orig-report-1',
        reusedFromVersion: 2,
        data: {
          ...ORIGINAL_DATA,
          billOfMaterials: null,
          notes: 'Kế thừa biên bản khảo sát gốc cho thiết bị thay thế PAN-2026-007',
        },
        attachments: state.report?.attachments ?? [],
      }
      state.confirmed = true
      state.appointmentStatus = 'CANCELLED'
      state.compatibilityBodies = [...(state.compatibilityBodies ?? []), json]
      return ok(res, surveyView(state))
    }

    // Buổi kiểm tra đã báo cáo và thiết bị hư của nó (lần mua mới, không lịch)
    const visitBase = `/technicians/me/after-sales/visits/${VISIT}`
    if (path === visitBase && req.method === 'GET') return ok(res, visitView(state))
    if (path === `${visitBase}/damaged-devices` && req.method === 'GET') return ok(res, [damagedDevice(state)])
    if (path === `${visitBase}/pickup-receipts` && req.method === 'GET') return ok(res, [])
    if (path === `${visitBase}/warranty-context` && req.method === 'GET')
      return ok(res, {
        visitId: VISIT,
        requestId: 'req-1',
        requestNumber: 'HM-2612-001',
        requestKind: 'FAULT',
        requestStatus: 'IN_PROGRESS',
        incidentAt: '2026-12-20T00:00:00Z',
        projectId: 'project-1',
        contractId: 'contract-a',
        handoverAt: '2026-06-01T00:00:00Z',
        installationWarrantyEndsAt: '2028-06-01T00:00:00Z',
        withinInstallationWarranty: true,
        warrantyScheduleState: 'RECORDED',
        installationWarranty: null,
        assets: [],
        disasterClaim: null,
        items: [],
      })
    if (path === '/technicians/me/after-sales/diagnostic-faults' && req.method === 'GET') return ok(res, [])
    if (path === `${visitBase}/damaged-devices/${ASSET}/replacement-purchase` && req.method === 'POST') {
      if (!Array.isArray(json.changesRequired))
        return fail(res, 400, 'AFTER_SALES_VALIDATION_FAILED', 'One or more fields are invalid.', {
          changesRequired: ['Required: [] or STRUCTURAL, ELECTRICAL, CONFIGURATION.'],
        })
      if (state.purchase)
        return ok(res, {
          surveyRequestId: NEW_SURVEY_REQUEST,
          appointmentId: null,
          created: false,
          originServiceRequestId: 'req-1',
          originServiceItemId: ITEM,
          originalAssetId: ASSET,
          originalSerialNumber: 'PAN-2026-007',
          originalContractId: 'contract-a',
          propertySiteId: 'site-1',
          requestStatus: 'NOT_COMPLETED',
          surveyReportId: 'new-report-1',
          surveyRequestStatus: 'Completed',
        })
      const reasons = [
        ...json.changesRequired.map((c) => `${String(c).toUpperCase()}_CHANGE_REQUIRED`),
        ...(state.surveyRequiredNext ?? []),
      ]
      state.surveyRequiredNext = null
      if (reasons.length > 0)
        return fail(res, 409, 'AFTER_SALES_REPLACEMENT_SURVEY_REQUIRED', 'A new survey is required.', {
          reasons,
          originalSurveyRequestId: 'orig-sr-1',
          originalReportId: 'orig-report-1',
          missing: [],
        })
      state.purchase = { openedAt: new Date().toISOString(), body: json }
      return ok(res, {
        surveyRequestId: NEW_SURVEY_REQUEST,
        appointmentId: null,
        created: true,
        originServiceRequestId: 'req-1',
        originServiceItemId: ITEM,
        originalAssetId: ASSET,
        originalSerialNumber: 'PAN-2026-007',
        originalContractId: 'contract-a',
        propertySiteId: 'site-1',
        requestStatus: 'NOT_COMPLETED',
        surveyReportId: 'new-report-1',
        surveyRequestStatus: 'Completed',
      })
    }
    if (path === `/technician/survey-requests/${NEW_SURVEY_REQUEST}/quotations` && req.method === 'GET')
      return ok(res, [])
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
