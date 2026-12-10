import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { isMissingDispatch } from '../src/features/dispatch/dispatchRules.ts'
import { insufficientReasonText, nextAttempt } from '../src/features/chat/chatRules.ts'
import {
  KNOWLEDGE_SHARE_CONFIRMATION,
  canPublishVersion,
  canReconfirmVersion,
  canUnpublish,
  isPendingShareReview,
  publishBody,
  shareConfirmationText,
} from '../src/features/knowledge/knowledgeRules.ts'
import {
  REGIONAL_LABEL,
  estimateBasisLabel,
  isRegionalBasis,
  regionReasonText,
  regionalCoverageText,
} from '../src/features/pre-surveys/regionalEstimate.ts'

// Backend PR #22: ước tính theo vùng TP.HCM 2025, kho tri thức dùng chung cho mọi vai trò, lý do thiếu nguồn của chatbot

const regional = (over = {}) => ({
  label: 'Ước tính trung bình khu vực TP.HCM (sau sáp nhập)',
  sampleCount: 26,
  succeededSampleCount: 26,
  coveredWeightFraction: 1,
  quality: 'COMPLETE',
  ...over,
})

describe('mô phỏng theo vùng TP.HCM', () => {
  test('nhãn cách tính: nhãn của backend trước, kết quả cũ có nhãn riêng, thiếu thông tin thì không đoán là cách mới', () => {
    assert.equal(estimateBasisLabel('HCMC_2025_REGIONAL_AREA_WEIGHTED', regional({ label: 'Nhãn BE' })), 'Nhãn BE')
    assert.equal(estimateBasisLabel('HCMC_2025_REGIONAL_AREA_WEIGHTED'), REGIONAL_LABEL)
    assert.match(estimateBasisLabel('SITE_POINT_PVGIS_LEGACY'), /cách cũ/)
    assert.equal(estimateBasisLabel(null), null)
    assert.equal(estimateBasisLabel(undefined), null)
    assert.equal(isRegionalBasis(null), false)
    assert.equal(isRegionalBasis('SITE_POINT_PVGIS_LEGACY'), false)
  })

  test('mọi phường của TP.HCM cũ, Bình Dương cũ, Bà Rịa - Vũng Tàu cũ, Côn Đảo đều chung một nhãn vùng', () => {
    const sites = ['TP.HCM cũ', 'Bình Dương cũ', 'Bà Rịa - Vũng Tàu cũ', 'Côn Đảo']
    const labels = new Set(sites.map(() => estimateBasisLabel('HCMC_2025_REGIONAL_AREA_WEIGHTED')))
    assert.deepEqual([...labels], [REGIONAL_LABEL])
  })

  test('mã lý do vùng có câu riêng; mã khác (LOCATION_MISSING, lỗi nhà cung cấp) không bị hiểu là lý do vùng', () => {
    assert.match(regionReasonText('REGION_NOT_SUPPORTED'), /ngoài TP.HCM/)
    assert.match(regionReasonText('REGION_UNKNOWN'), /Cập nhật địa chỉ/)
    assert.match(regionReasonText('REGIONAL_BASELINE_DISABLED'), /tạm tắt/)
    assert.match(regionReasonText('REGIONAL_COVERAGE_INSUFFICIENT'), /Chưa đủ điểm mẫu/)
    assert.equal(regionReasonText('LOCATION_MISSING'), null)
    assert.equal(regionReasonText(null), null)
  })

  test('độ phủ lấy số của backend, kể cả khi thiếu điểm mẫu', () => {
    assert.match(regionalCoverageText(regional()), /26 \/ 26 điểm mẫu, phủ 100\s?%/)
    const degraded = regionalCoverageText(regional({ succeededSampleCount: 21, coveredWeightFraction: 0.853 }))
    assert.match(degraded, /21 \/ 26/)
    assert.match(degraded, /85,3\s?%/)
  })
})

describe('kho tri thức dùng chung', () => {
  const version = (versionId, status) => ({ versionId, status, versionNumber: 1 })
  const doc = (status, share, publishedVersionId = 'v1') => ({
    documentId: 'd',
    status,
    revision: 7,
    publishedVersionId,
    sharedVisibility: share ? { scope: 'ALL_SIGNED_IN_ROLES', status: share } : null,
    versions: [],
    jobs: [],
  })

  test('chưa tick xác nhận thì không có body để gửi; tick rồi thì body đúng revision, versionId, ghi chú', () => {
    assert.equal(publishBody({ revision: 7 }, 'v1', false, ''), null)
    assert.deepEqual(publishBody({ revision: 7 }, 'v1', true, '  đã kiểm  '), {
      versionId: 'v1',
      revision: 7,
      confirmSharedVisibility: true,
      note: 'đã kiểm',
    })
    assert.equal(publishBody({ revision: 7 }, 'v1', true, '').note, null)
    assert.equal(publishBody({ revision: 7 }, 'v1', true, 'x'.repeat(1001)), null)
  })

  test('câu cảnh báo: dùng câu backend gửi kèm lỗi 400, thiếu thì dùng câu chuẩn', () => {
    assert.equal(shareConfirmationText({ details: { confirmation: 'Câu của BE' } }), 'Câu của BE')
    assert.equal(shareConfirmationText({ details: {} }), KNOWLEDGE_SHARE_CONFIRMATION)
    assert.equal(shareConfirmationText(null), KNOWLEDGE_SHARE_CONFIRMATION)
    assert.match(KNOWLEDGE_SHARE_CONFIRMATION, /MỌI người dùng đã đăng nhập/)
  })

  test('tài liệu cũ đang công bố, chờ duyệt chia sẻ: duyệt lại được đúng bản đang công bố, vẫn gỡ công bố được', () => {
    const pending = doc('PUBLISHED', 'PENDING_REVIEW')
    assert.equal(isPendingShareReview(pending), true)
    assert.equal(canReconfirmVersion(pending, version('v1', 'PUBLISHED')), true)
    assert.equal(canReconfirmVersion(pending, version('v0', 'SUPERSEDED')), false)
    assert.equal(canUnpublish(pending), true)
  })

  test('đã duyệt, chưa công bố hay đã lưu trữ thì không có nút duyệt lại', () => {
    assert.equal(canReconfirmVersion(doc('PUBLISHED', 'APPROVED'), version('v1', 'PUBLISHED')), false)
    assert.equal(canReconfirmVersion(doc('UNPUBLISHED', 'NOT_PUBLISHED'), version('v1', 'WITHDRAWN')), false)
    assert.equal(canReconfirmVersion(doc('ARCHIVED', null), version('v1', 'PUBLISHED')), false)
    // Dữ liệu cũ thiếu sharedVisibility: không tự coi là chờ duyệt
    assert.equal(isPendingShareReview(doc('PUBLISHED', null)), false)
    // Bản mới nạp xong vẫn công bố như cũ, còn bản đang công bố thì không qua nút Công bố
    assert.equal(canPublishVersion(doc('PUBLISHED', 'APPROVED'), version('v2', 'READY_FOR_REVIEW')), true)
    assert.equal(canPublishVersion(doc('PUBLISHED', 'PENDING_REVIEW'), version('v1', 'PUBLISHED')), false)
  })
})

describe('chatbot: lý do thiếu nguồn', () => {
  test('mỗi mã có câu riêng; mã lạ hoặc không có mã dùng câu chung, không phải câu lỗi máy chủ', () => {
    const codes = [
      'NO_PUBLISHED_DOCUMENTS',
      'NO_INDEXED_CHUNKS',
      'BELOW_MIN_SCORE',
      'MODEL_INSUFFICIENT',
      'CITATIONS_REVOKED',
    ]
    const texts = codes.map(insufficientReasonText)
    assert.equal(new Set(texts).size, codes.length)
    for (const code of ['UNSPECIFIED', 'SOMETHING_NEW', null, undefined])
      assert.match(insufficientReasonText(code), /Chưa có đủ tài liệu được duyệt/)
    for (const text of texts) assert.doesNotMatch(text, /máy chủ|hết tài nguyên/i)
  })

  test('gửi lại cùng câu (ô hỏi được trả lại câu sau lỗi) dùng lại clientMessageId', () => {
    const first = nextAttempt('Bảo hành bao lâu?', null, null, () => 'id-1')
    const again = nextAttempt(first.attempt.text, null, first.attempt, () => 'id-2')
    assert.equal(again.body.clientMessageId, 'id-1')
    const other = nextAttempt('Câu khác', null, first.attempt, () => 'id-3')
    assert.equal(other.body.clientMessageId, 'id-3')
  })
})

describe('điều phối: 404 nào là "chưa có"', () => {
  test('chỉ 404 DISPATCH_REQUEST_NOT_FOUND là chưa nhờ xếp kỹ thuật viên; 404 khác và lỗi khác không bị nuốt', () => {
    assert.equal(isMissingDispatch({ status: 404, code: 'DISPATCH_REQUEST_NOT_FOUND' }), true)
    assert.equal(isMissingDispatch({ status: 404, code: null }), false)
    assert.equal(isMissingDispatch({ status: 404, code: 'SURVEY_REQUEST_NOT_FOUND' }), false)
    assert.equal(isMissingDispatch({ status: 404, code: 'DISPATCH_PROPOSAL_NOT_FOUND' }), false)
    for (const status of [401, 403, 409, 422, 429, 500, 503])
      assert.equal(isMissingDispatch({ status, code: 'DISPATCH_REQUEST_NOT_FOUND' }), false)
    assert.equal(isMissingDispatch(new TypeError('Failed to fetch')), false)
    assert.equal(isMissingDispatch(null), false)
  })
})
