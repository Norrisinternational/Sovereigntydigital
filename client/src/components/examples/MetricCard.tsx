import MetricCard from '../MetricCard'
import { Music2, AlertTriangle, DollarSign, TrendingUp } from 'lucide-react'

export default function MetricCardExample() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      <MetricCard title="Total Songs" value={248} icon={Music2} description="+12 this month" />
      <MetricCard title="Active Claims" value={186} icon={TrendingUp} description="75% of catalog" />
      <MetricCard title="Conflicts" value={34} icon={AlertTriangle} description="Needs attention" />
      <MetricCard title="Est. Royalties" value="$124.5K" icon={DollarSign} description="+8.2% vs last month" />
    </div>
  )
}
