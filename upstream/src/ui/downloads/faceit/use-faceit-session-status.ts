import { useCallback, useEffect, useState } from 'react';

export function useFaceitSessionStatus() {
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined);

  const checkStatus = useCallback(async () => {
    try {
      const result = await window.csdm.getFaceitSessionStatus();
      setSignedIn(result.signedIn);
    } catch {
      setSignedIn(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkStatus();
    }, 0);
    const onFocus = () => {
      void checkStatus();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [checkStatus]);

  return { signedIn, refreshStatus: checkStatus };
}
