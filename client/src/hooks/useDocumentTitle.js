import { useEffect } from 'react';

export const useDocumentTitle = (title, description) => {
  useEffect(() => {
    const prevTitle = document.title;
    if (title) {
      document.title = `${title} | EventNest`;
    }
    if (description) {
      const meta = document.querySelector('meta[name="description"]');
      if (meta) {
        meta.setAttribute('content', description);
      }
    }
    return () => {
      document.title = prevTitle;
    };
  }, [title, description]);
};
