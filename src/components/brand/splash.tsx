import { LogoMark, WORDMARK } from "@/components/brand/logo";

/**
 * Krátká úvodní animace jen na telefonu: kniha vyjede zespodu, vysune se
 * nápis a obrazovka zmizí (celkem cca 1,2 s). Jen při prvním otevření
 * v relaci (SPLASH_SCRIPT), ne při přechodech mezi stránkami. Čisté CSS –
 * nic nečeká na JavaScript, taky se nikdy nezasekne.
 */
export function Splash() {
  return (
    <div id="wh-splash" aria-hidden>
      <div className="wh-splash-inner">
        <LogoMark className="wh-splash-mark" />
        <span className="wh-splash-word-wrap">
          <svg viewBox="0 3 52 11.3" className="wh-splash-word">
            <path d={WORDMARK} fill="currentColor" />
          </svg>
        </span>
      </div>
    </div>
  );
}

/** Spustí se před vykreslením: animace jen jednou za relaci. */
export const SPLASH_SCRIPT =
  "try{var s=sessionStorage;if(s.getItem('wh-splash'))document.documentElement.classList.add('wh-no-splash');else s.setItem('wh-splash','1')}catch(e){}";
