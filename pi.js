let sdkRequested = false;

function loadPiSdk() {
  if (window.Pi) return Promise.resolve(window.Pi);
  if (sdkRequested) {
    return new Promise((resolve) => {
      const wait = setInterval(() => {
        if (window.Pi) {
          clearInterval(wait);
          resolve(window.Pi);
        }
      }, 120);
      setTimeout(() => {
        clearInterval(wait);
        resolve(window.Pi || null);
      }, 5000);
    });
  }

  sdkRequested = true;
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://sdk.minepi.com/pi-sdk.js';
    script.async = true;
    script.onload = () => resolve(window.Pi || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

export async function initPi() {
  const Pi = await loadPiSdk();
  if (!Pi) return null;

  try {
    if (!window.__skillmePiInitDone) {
      Pi.init?.({ version: '2.0', sandbox: Boolean(window.SKILLME_PI_SANDBOX) });
      window.__skillmePiInitDone = true;
    }
  } catch (error) {
    console.warn('Pi init skipped:', error);
  }

  return Pi;
}

export async function loginWithPi() {
  const Pi = await initPi();
  if (!Pi?.authenticate) return null;

  const authResult = await Pi.authenticate(['username', 'payments'], () => {});
  const uid = authResult?.uid || authResult?.user?.uid || authResult?.username || authResult?.user?.username;
  const username = authResult?.user?.username || authResult?.username || 'Pi Player';

  return {
    id: uid || `pi-${username}`,
    username,
    provider: 'pi',
    raw: authResult
  };
}

export function isPiEnvironment() {
  return Boolean(window.Pi) || /minepi|pi browser/i.test(navigator.userAgent || '');
}

export async function createPiPayment(paymentData = {}) {
  const Pi = await initPi();
  if (!Pi?.createPayment) {
    return { ok: false, message: 'Pi payment SDK unavailable. Structure is ready for future use.', paymentData };
  }

  return Pi.createPayment({
    amount: paymentData.amount || 1,
    memo: paymentData.memo || 'SkillMe booster purchase',
    metadata: paymentData.metadata || { feature: 'booster' }
  }, {
    onReadyForServerApproval: () => {},
    onReadyForServerCompletion: () => {},
    onCancel: () => {},
    onError: (error) => console.error('Pi payment error', error)
  });
}
