"use client";


import { IconBrandWhatsapp, IconPhone } from "@tabler/icons-react";
import Link from "next/link";
import { useMemo } from "react";


const PHONE = "+919911636888"; // international format, no +, spaces or dashes


function buildWaLink(baseMsg: string) {
  // Encode and include current page URL for context
  const url = typeof window !== "undefined" ? window.location.href : "";
  const msg = `${baseMsg}${url ? `%0A%0APage:%20${encodeURIComponent(url)}` : ""}`;
  return `https://wa.me/${PHONE}?text=${msg}`;
}


export default function Whatsapp() {
  const href = useMemo(
    () => buildWaLink(encodeURIComponent("Hello Caishen United – I'd like to know more about: ")),
    []
  );


  return (
    <>
      {/* WhatsApp Button - Lower z-index to stay behind cart drawer */}
      <div
        className="fixed z-[30] right-2 bottom-[124px] md:right-6 md:bottom-[160px]"
        aria-live="polite"
      >
        <Link
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          title="Chat on WhatsApp"
          data-cta="whatsapp-fab"
          data-channel="whatsapp"
          className="group relative inline-flex items-center justify-center"
        >
          {/* Ping ring */}
          <span className="absolute inset-0 rounded-xl ring-2 ring-emerald-300/50 animate-ping hidden md:block" />


          {/* Button */}
          <span
            className="
              relative inline-flex h-8 w-8 md:h-12 md:w-12 items-center justify-center rounded-lg md:rounded-xl
              bg-emerald-500 text-white shadow-lg shadow-emerald-500/20
              transition-all duration-300
              hover:translate-y-[-2px] hover:shadow-xl hover:shadow-emerald-500/30
              active:translate-y-0
              focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2
              dark:shadow-emerald-400/10 dark:hover:shadow-emerald-400/20
            "
          >
            <IconBrandWhatsapp className="h-4 w-4 md:h-6 md:w-6" aria-hidden="true" />
          </span>
        </Link>
      </div>


      {/* Call Button - Mobile Only - Lower z-index to stay behind cart drawer */}
      <div
        className="fixed z-[30] right-2 bottom-[84px] md:hidden"
        aria-live="polite"
      >
        <a
          href={`tel:${PHONE}`}
          aria-label="Call us"
          title="Call us"
          data-cta="call-fab"
          data-channel="phone"
          className="group relative inline-flex items-center justify-center"
        >
          {/* Button */}
          <span
            className="
              relative inline-flex h-8 w-8 md:h-12 md:w-12 items-center justify-center rounded-lg md:rounded-xl
              bg-blue-500 text-white shadow-lg shadow-blue-500/20
              transition-all duration-300
              hover:translate-y-[-2px] hover:shadow-xl hover:shadow-blue-500/30
              active:translate-y-0
              focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2
              dark:shadow-blue-400/10 dark:hover:shadow-blue-400/20
            "
          >
            <IconPhone className="h-4 w-4 md:h-6 md:w-6" aria-hidden="true" />
          </span>
        </a>
      </div>
    </>
  );
}