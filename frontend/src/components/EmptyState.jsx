import { motion } from 'framer-motion';

export default function EmptyState({
  image = '/images/milk-cans-pouring.jpg',
  title = 'No records found',
  description = 'Start adding entries to see real-time village dairy data here.',
  action = null,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="dairy-card flex flex-col items-center justify-center px-6 py-10 text-center"
    >
      <div className="mb-4 h-28 w-44 overflow-hidden rounded-2xl border border-line shadow-soft">
        <img src={image} alt={title} className="h-full w-full object-cover" />
      </div>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}
