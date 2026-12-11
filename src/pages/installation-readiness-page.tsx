import { useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { CHECKLIST_STATUS_LABELS } from '@/common/installation'
import { Badge } from '@/components/common/ui/badge'
import { Button, ButtonLink } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { Panel, PanelHeader } from '@/components/common/ui/panel'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { usePageCrumb } from '@/components/layout/page-crumb'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { SurveyConclusion } from '@/features/contract-review/SurveyConclusion'
import { readinessItemTitle, readinessMeta, reviewStatusMeta } from '@/features/contract-review/reviewDisplay'
import { Facts } from '@/features/pre-surveys/Facts'
import { shortCode } from '@/features/pre-surveys/preSurveyDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useDecideReadinessMutation, useInstallationReadinessQuery } from '@/hooks/useContractSigning'
import { ROUTES, withId } from '@/routes/paths'
import type { InstallationReadinessView } from '@/types/res/contractSigningRes'

// Duyệt đủ điều kiện thi công: quản lý quyết định, quản trị chỉ xem. Checklist cập nhật ở trang công trình. Trước khi duyệt thì kỹ
// thuật viên chưa bắt đầu thi công được

function Decision({ view: v }: { view: InstallationReadinessView }) {
  const decide = useDecideReadinessMutation(v.projectId)
  const [open, setOpen] = useState<boolean | null>(null)
  const ready =
    v.contractReady &&
    v.blockingItems.length === 0 &&
    (v.missingAssessment ?? []).length === 0 &&
    v.contractTechnicalReviewStatus === 'APPROVED'
  return (
    <div className="flex flex-wrap gap-3">
      {v.readinessStatus !== 'APPROVED' && (
        <Button icon="verified" variant="primary" disabled={!ready} onClick={() => setOpen(true)}>
          Duyệt đủ điều kiện
        </Button>
      )}
      <Button icon="undo" variant="warn" onClick={() => setOpen(false)}>
        Chưa đạt
      </Button>
      <ReasonDialog
        open={open !== null}
        title={open ? 'Duyệt đủ điều kiện thi công?' : 'Ghi nhận chưa đạt?'}
        description={open ? 'Kỹ thuật viên bắt đầu thi công được sau khi bạn duyệt.' : 'Ghi rõ phần cần xử lý.'}
        label={open ? 'Ghi chú' : 'Lý do'}
        optional={open === true}
        submitLabel={open ? 'Duyệt' : 'Ghi nhận'}
        variant={open ? 'primary' : 'warn'}
        icon={open ? 'verified' : 'undo'}
        onSubmit={async (reason) => {
          await decide.mutateAsync({ revision: v.revision, approve: open === true, reason: reason || null })
          toast.success(open ? 'Đã duyệt đủ điều kiện thi công' : 'Đã ghi nhận chưa đạt')
        }}
        onClose={() => setOpen(null)}
      />
    </div>
  )
}

function Readiness({ view: v, canDecide }: { view: InstallationReadinessView; canDecide: boolean }) {
  const meta = readinessMeta(v.readinessStatus, v.gated)
  const blocking = new Set(v.blockingItems)
  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader title="Kết luận" action={<Badge tone={meta.tone}>{meta.label}</Badge>} />
        <div className="space-y-4">
          {v.reason && (
            <Notice tone={v.readinessStatus === 'REJECTED' ? 'danger' : 'info'} title="Ghi chú của quản lý">
              {v.reason}
            </Notice>
          )}
          <Facts
            items={[
              { k: 'Hợp đồng', v: v.contractReady ? 'Đã trả 30% và ký đủ' : 'Chưa trả 30% hoặc chưa ký đủ' },
              {
                k: 'Duyệt kỹ thuật hợp đồng',
                v: v.contractTechnicalReviewStatus ? reviewStatusMeta(v.contractTechnicalReviewStatus).label : '—',
              },
              {
                k: 'Checklist',
                v: blocking.size === 0 ? 'Đủ mục bắt buộc' : `Còn ${blocking.size} mục bắt buộc`,
              },
              { k: 'Quyết định gần nhất', v: v.decidedAt ? `Lần ${v.round}, ${formatMoment(v.decidedAt)}` : 'Chưa có' },
            ]}
          />
          {canDecide && v.gated && <Decision view={v} />}
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Checklist trước thi công" description="Cập nhật từng mục ở trang công trình." />
        <Table stack>
          <thead>
            <tr>
              <Th>Mục</Th>
              <Th>Trạng thái</Th>
              <Th>Ghi chú</Th>
            </tr>
          </thead>
          <tbody>
            {v.checklist.map((i) => (
              <Tr key={i.itemId}>
                <Td label="Mục">
                  <span className="font-medium text-fg">{readinessItemTitle(i)}</span>
                  {!i.isRequired && <p className="text-meta text-fg-2">Không bắt buộc</p>}
                </Td>
                <Td label="Trạng thái">
                  <Badge tone={blocking.has(i.code) ? 'warn' : i.status === 'SATISFIED' ? 'ok' : 'neutral'}>
                    {CHECKLIST_STATUS_LABELS[i.status] ?? i.status}
                  </Badge>
                  {i.verifiedAt && <p className="tnum mt-1 text-meta text-fg-2">{formatMoment(i.verifiedAt)}</p>}
                </Td>
                <Td label="Ghi chú">{i.note || '—'}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Panel>

      <Panel>
        <PanelHeader title="Khảo sát kỹ thuật" />
        <div className="space-y-4">
          {(v.missingAssessment ?? []).length > 0 && (
            <Notice tone="warn">
              Khảo sát chưa đủ đánh giá kết cấu hoặc điện. Kỹ thuật viên cần sửa biên bản trước.
            </Notice>
          )}
          <SurveyConclusion survey={v.technicalSurvey} />
          {(v.reusableSurveyEvidence ?? []).length > 0 && (
            <p className="text-body text-fg-2">
              Biên bản có {v.reusableSurveyEvidence!.length} ảnh và tài liệu, xem ở trang yêu cầu khảo sát.
            </p>
          )}
        </div>
      </Panel>
    </div>
  )
}

function InstallationReadinessPage({ portal }: { portal: 'manage' | 'admin' }) {
  const { id = '' } = useParams()
  const query = useInstallationReadinessQuery(id)
  usePageCrumb(`Dự án ${shortCode(id)}`)
  return (
    <>
      <PageHeader
        back={{ to: ROUTES[portal].installations, label: 'Thi công' }}
        title={`Điều kiện thi công, dự án ${shortCode(id)}`}
        actions={
          <ButtonLink to={withId(ROUTES[portal].installation, id)} icon="apartment">
            Trang công trình
          </ButtonLink>
        }
      />
      <QueryBoundary query={query}>{(v) => <Readiness view={v} canDecide={portal === 'manage'} />}</QueryBoundary>
    </>
  )
}

export const ManageInstallationReadinessPage = () => <InstallationReadinessPage portal="manage" />
export const AdminInstallationReadinessPage = () => <InstallationReadinessPage portal="admin" />
