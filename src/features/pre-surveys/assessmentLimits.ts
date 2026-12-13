// Độ dài tối đa của hồ sơ khách và địa điểm, bám CreateCustomerProfileCommandValidator / CreatePropertySiteCommandValidator của
// backend (eaea35b). Kiểm trên chuỗi đã bỏ khoảng trắng hai đầu, đúng chuỗi được gửi đi. Không import giá trị qua "@/" để chạy
// được bằng node --test

export const PROFILE_LIMITS = { companyName: 255, taxCode: 50, note: 1000 } as const
export const SITE_LIMITS = { name: 150, ward: 100, streetLine: 255, surfaceMaterial: 100, note: 1000 } as const

/** Câu lỗi khi quá dài, null khi hợp lệ */
export const tooLong = (value: string, max: number) => (value.trim().length > max ? `Tối đa ${max} ký tự.` : null)
