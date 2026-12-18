import { Wordmark } from "@/components/brand/logo";

/**
 * Krátká úvodní animace jen na telefonu: nápis WEILHUB vyjede zespodu
 * a obrazovka zmizí (celkem cca 1,2 s). Jen při prvním otevření
 * v relaci (SPLASH_SCRIPT), ne při přechodech mezi stránkami. Čisté CSS –
 * nic nečeká na JavaScript, taky se nikdy nezasekne.
 */
export function Splash() {
  return (
    <div id="wh-splash" aria-hidden>
      <div className="wh-splash-inner">
        <Wordmark className="wh-splash-word" />
      </div>
    </div>
  );
}

/** Spustí se před vykreslením: animace jen jednou za relaci. */
export const SPLASH_SCRIPT =
  "try{var s=sessionStorage;if(s.getItem('wh-splash'))document.documentElement.classList.add('wh-no-splash');else s.setItem('wh-splash','1')}catch(e){}";
