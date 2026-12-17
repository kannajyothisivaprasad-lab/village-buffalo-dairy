import { motion } from 'framer-motion';
import AnimatedCounter from './AnimatedCounter';

export default function StatCard({
  title,
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  subtitle = '',
  icon: Icon,
  accent = 'saffron',
  index = 0,
}) {
  const isGreen = accent === 'green';
  const isDanger = accent === 'danger';

  const iconBg = isGreen
    ? 'bg-indiaGreen-soft text-indiaGreen border-indiaGreen-border'
    : isDanger
      ? 'bg-danger-soft text-danger border-danger-border'
      : 'bg-saffron-soft text-saffron-deep border-saffron-border';

  const barColor = isGreen ? 'bg-indiaGreen' : isDanger ? 'bg-danger' : 'bg-saffron';

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.3) }}
      whileHover={{ y: -2 }}
      className="dairy-card relative overflow-hidden p-5 transition-shadow hover:shadow-cardHover"
    >
      <div className={`absolute left-0 top-0 h-full w-1 ${barColor}`} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-ink">
            <AnimatedCounter value={value} decimals={decimals} prefix={prefix} suffix={suffix} />
          </p>
          {subtitle && <p className="mt-1.5 text-xs text-muted">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${iconBg}`}>
            <Icon size={20} />
          </div>
        )}
      </div>
    </motion.div>
  );
}
