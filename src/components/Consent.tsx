"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { trackConversionEvent } from "@/lib/conversion-client";
const ga = process.env.NEXT_PUBLIC_GA_ID,
  meta = process.env.NEXT_PUBLIC_META_PIXEL_ID;
type Fn = (...args: unknown[]) => void;
const browser = () =>
  window as Window & {
    fbq?: Fn & {
      queue: unknown[][];
      callMethod?: Fn;
      loaded: boolean;
      version: string;
    };
    dataLayer?: unknown[][];
  };
function script(src: string) {
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}
function load(path: string, choice: string) {
  const w = browser();
  if (ga && /^G-[A-Z0-9]+$/.test(ga) && choice[0] === "y") {
    const send: Fn = function () {
      // Google tag expects the arguments object for queued commands.
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer?.push(arguments as unknown as unknown[]);
    };
    if (!w.dataLayer) {
      w.dataLayer = [];
      script("https://www.googletagmanager.com/gtag/js?id=" + ga);
      send("js", new Date());
      send("config", ga, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });
    }
    send("event", "page_view", { page_location: location.origin + path });
  }
  if (meta && /^\d+$/.test(meta) && choice[1] === "y") {
    if (!w.fbq) {
      const pixel: Fn = (...args) => {
        if (w.fbq?.callMethod) w.fbq.callMethod(...args);
        else w.fbq?.queue.push(args);
      };
      w.fbq = Object.assign(pixel, {
        queue: [] as unknown[][],
        loaded: true,
        version: "2.0",
      });
      script("https://connect.facebook.net/en_US/fbevents.js");
      pixel("init", meta);
    }
    w.fbq("track", "PageView");
  }
}
export function Consent() {
  const path = usePathname();
  const [choice, setChoice] = useState(""),
    [open, setOpen] = useState(false);
  const visible =
    path === "/" ||
    path.startsWith("/produkt/") ||
    path === "/polityka-prywatnosci";
  useEffect(() => {
    if (!visible) return;
    let value = "";
    try {
      value = localStorage.getItem("sc-consent") || "";
    } catch {
      return;
    }
    const t = setTimeout(() => {
      setChoice(value);
      setOpen(!value);
      if (value) load(path, value);
    }, 0);
    return () => clearTimeout(t);
  }, [path, visible]);
  function save(value: string) {
    try {
      localStorage.setItem("sc-consent", value);
      if (value[0] === "n") {
        localStorage.removeItem("szczypta_conversion_visitor_id");
        sessionStorage.removeItem("szczypta_conversion_session_id");
        sessionStorage.removeItem("szczypta_conversion_session_started_at");
      }
    } catch {
      setOpen(false);
      return;
    }
    setOpen(false);
    if (choice && choice !== value) {
      location.reload();
      return;
    }
    if (!choice) {
      load(path, value);
      trackConversionEvent({ eventType: "page_view", pagePath: path });
    }
    setChoice(value);
  }
  if (!visible) return null;
  return open ? (
    <aside className="sc-consent" aria-label="Ustawienia prywatności">
      <strong>Twoja prywatność</strong>
      <p>
        Do działania sklepu wystarczą niezbędne cookies. Możesz osobno włączyć
        pomiar odwiedzin{meta ? " i reklamę" : ""}.{" "}
        <a className="underline" href="/polityka-prywatnosci">
          Szczegóły
        </a>
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          save((f.has("a") ? "y" : "n") + (f.has("m") ? "y" : "n"));
        }}
      >
        <label>
          <input name="a" type="checkbox" defaultChecked={choice[0] === "y"} />{" "}
          Analityka sklepu{ga ? " i Google Analytics" : ""}
        </label>
        {meta && (
          <label>
            <input
              name="m"
              type="checkbox"
              defaultChecked={choice[1] === "y"}
            />{" "}
            Meta Pixel
          </label>
        )}
        <div>
          <button type="button" onClick={() => save("nn")}>
            Tylko niezbędne
          </button>
          <button>Zapisz wybór</button>
          <button type="button" onClick={() => save(meta ? "yy" : "yn")}>
            Akceptuję wszystkie
          </button>
        </div>
      </form>
    </aside>
  ) : (
    <button className="underline" onClick={() => setOpen(true)}>
      Ustawienia cookies
    </button>
  );
}
