/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type SignContractRequest = {
  documentHash?: string | null
  /** Format: int32 */
  approvedRevision?: number | null
  acceptTerms?: boolean
  acceptanceStatementVersion?: string | null
  /** Format: uuid */
  signatureFileId?: string | null
  reviewNote?: string | null
}

export type SigningReasonRequest = {
  reason?: string | null
  /** Format: int32 */
  signingSession?: number | null
}

export type SigningResetAnswerRequest = {
  confirm?: boolean
  /** Format: int32 */
  signingSession?: number | null
  /** Format: uuid */
  resetRequestId?: string | null
}
