import toast from 'react-hot-toast';

export const useNotify = () => ({
  success: (msg) => toast.success(msg, { duration: 3500 }),
  error:   (msg) => toast.error(msg,   { duration: 4500 }),
  warning: (msg) => toast(msg, { icon: '⚠️', duration: 4000 }),
  info:    (msg) => toast(msg, { icon: 'ℹ️', duration: 3500 }),
  promise: (promise, msgs) => toast.promise(promise, msgs),
});
