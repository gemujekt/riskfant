/**
 * Earliest browser entry. No application module may be imported until this tab
 * owns the process-wide single-writer capability.
 *
 * Order of the start:
 * 1. Single-writer ownership (core/single-writer-bootstrap.js), which also
 *    installs the partitioned storage view of this build.
 * 2. Visible reporting of refused commits, before anything can submit.
 * 3. Browser support (IndexedDB, Web Crypto and the other mandatory APIs).
 * 4. First start: the repository of this build's scope is published once
 *    (portfolio/portfolio-first-start.js); later starts only verify it.
 * 5. Portfolio boot on the repository.
 * 6. Application start (ui-v2/app.js), guarded by core/start-guard.js: an
 *    assessment that keeps aborting it is left closed.
 *
 * Every failure before the application runs ends on the storage-authority
 * screen with the read-only rescue; nothing starts on an empty or unverified
 * store.
 */
import './styles/single-writer.css';
import {
  acquireSingleWriter,
  markSingleWriterAppBooted,
  markSingleWriterAppBootStarted,
  registerSingleWriterBootContinuation,
} from './core/single-writer-bootstrap.js';

// Public readiness marker for delivery and browser-test consumers. It stays
// false for ownership blocks and every recovery path and flips only after the
// complete awaited application start succeeds.
globalThis.__RKF_APP_BOOTED__ = false;

const ownsWriter = () => globalThis.__RKF_SINGLE_WRITER__?.assertOwnership?.()?.ok === true;

async function showBootRecovery(detail) {
  globalThis.__RKF_APP_BOOTED__ = false;
  const recovery = await import('./core/persistence/storage-authority-screen.js');
  recovery.mountStorageAuthorityRecovery(detail);
}

async function bootApplication() {
  let startGuard = null;
  try {
    const errorUi = await import('./core/persistence/persistence-error-ui.js');
    errorUi.installSubmittedCommitFailureReporting();
    // Without the mandatory browser functions the build shows "browser not
    // supported" instead of starting.
    const support = await import('./core/persistence/browser-support.js');
    if ((await support.guardIndexedDbBrowserSupport()).ok !== true) return;
    if (!ownsWriter()) return;

    const firstStart = await import('./portfolio/portfolio-first-start.js');
    const published = await firstStart.ensurePortfolioRepository();
    if (!ownsWriter()) return;
    if (published?.ok !== true) {
      await showBootRecovery(published);
      return;
    }

    // The portfolio binds the repository with the lifecycle on the active
    // project's document, or locks with a reason.
    const portfolioWorking = await import('./portfolio/portfolio-working-boot.js');
    const booted = await portfolioWorking.bootPortfolioWorkingStore();
    if (!ownsWriter()) return;
    if (booted?.ok !== true) {
      await showBootRecovery(booted);
      return;
    }
    const portfolioBoot = booted.portfolio;

    startGuard = await import('./core/start-guard.js');
    markSingleWriterAppBootStarted();
    const main = await import('./ui-v2/app.js');
    if (typeof main.startApplication !== 'function') {
      throw new Error('application-ready-contract-unavailable');
    }
    const ready = await main.startApplication({
      unloadedId: portfolioBoot?.activePointerResolved?.projectId || null,
    });
    if (ready?.ok !== true) {
      startGuard.startFailed();
      await showBootRecovery(ready?.failure || ready);
      return;
    }

    markSingleWriterAppBooted();
    globalThis.__RKF_APP_BOOTED__ = true;
    document.documentElement.dataset.rkfBootState = 'ready';
    document.documentElement.classList.remove('rkf-boot-pending');
    document.dispatchEvent(new Event('riskfant:application-visible'));
    // The start counts as completed once the interface was painted. A tab in the background is not
    // painted; there the time decides.
    const completed = () => startGuard.startCompleted(ready.assessmentId);
    requestAnimationFrame(() => setTimeout(completed));
    setTimeout(completed, 1000);
    if (portfolioBoot) {
      // The notices of the portfolio once the interface is built. The application already
      // runs: a failing notice never reaches the recovery path.
      try {
        const notices = await import('./portfolio/portfolio-delete-notice.js');
        notices.announcePortfolioBootNotices(portfolioBoot);
      } catch (error) {
        console.error('[RKF] Portfolio boot notices failed:', error);
      }
    }
  } catch (error) {
    startGuard?.startFailed();
    try {
      await showBootRecovery({
        ok: false,
        source: 'application-bootstrap',
        stage: 'application-start',
        reason: error?.message || 'application-start-failed',
        dataPreserved: false,
      });
    } catch {
      // Last-resort coordination screen. This path is reachable only when the
      // dedicated recovery module itself cannot be evaluated.
      globalThis.__RKF_SINGLE_WRITER__.blockForRecovery({
        reason: error?.message || 'recovery-failed',
      });
    }
  }
}

async function bootstrap() {
  const ownership = await acquireSingleWriter();
  registerSingleWriterBootContinuation(bootApplication);
  if (ownership.ok === true) await bootApplication();
}

void bootstrap();
