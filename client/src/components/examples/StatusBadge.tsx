import StatusBadge from '../StatusBadge'

export default function StatusBadgeExample() {
  return (
    <div className="flex flex-wrap gap-2">
      <StatusBadge status="conflict" percentage={107.14} />
      <StatusBadge status="insufficient" percentage={62.5} />
      <StatusBadge status="complete" percentage={100} />
      <StatusBadge status="active" />
      <StatusBadge status="pending" />
    </div>
  )
}
