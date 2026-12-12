/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type SigningRejectRequest = {
  reason?: string | null
  /** Format: int32 */
  expectedRevision?: number | null
}
