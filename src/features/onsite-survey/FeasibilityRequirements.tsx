import { FEASIBILITY_REQUIREMENTS } from '@/common/onsiteSurvey'

// Ba yêu cầu mà "Lắp được" bảo đảm (kết cấu mái, PCCC, đấu nối điện). Dùng trong mô tả của lựa chọn ở form kỹ thuật viên
// (nằm trong <label>, nên chỉ dùng <span>) và ở khối phương án lắp đặt của quản lý / quản trị
export function FeasibilityRequirements({ className }: { className?: string }) {
  return (
    <span className={className}>
      {FEASIBILITY_REQUIREMENTS.map((requirement) => (
        <span key={requirement.key} className="mt-1 block">
          <span className="font-medium text-fg-2">{requirement.label}:</span> {requirement.text}
        </span>
      ))}
    </span>
  )
}
