import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle } from 'lucide-react';

export default function FormAlert({ message }) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: [0, -4, 4, -2, 2, 0] }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
          className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-[#9A3412]"
          role="alert"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span>{message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
