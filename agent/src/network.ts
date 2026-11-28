import dns from "node:dns";

const soclaasHostname = "soclaas-api.comp.nus.edu.sg";

/**
 * SOClaaS is exposed on this machine through a loopback TLS tunnel. Keep the
 * public hostname for certificate/SNI validation while routing only this
 * process to the local tunnel, equivalent to curl --resolve.
 */
export function installSoclaasLoopbackRoute(): void {
  const originalLookup = dns.lookup.bind(dns);
  dns.lookup = ((hostname: string, options: unknown, callback?: unknown) => {
    if (hostname !== soclaasHostname) {
      return originalLookup(hostname, options as never, callback as never);
    }

    if (typeof options === "function") {
      return options(null, "127.0.0.1", 4);
    }

    const done = callback as (
      error: NodeJS.ErrnoException | null,
      address: string | dns.LookupAddress[],
      family?: number,
    ) => void;
    if ((options as dns.LookupOptions | undefined)?.all) {
      return done(null, [{ address: "127.0.0.1", family: 4 }]);
    }
    return done(null, "127.0.0.1", 4);
  }) as typeof dns.lookup;
}
