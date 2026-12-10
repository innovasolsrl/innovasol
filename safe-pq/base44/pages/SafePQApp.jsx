import React, { useEffect, useRef } from "react";
import { avviaSafePQ } from "@/components/safepq/SafePQEngine";

// App web Safe PQ: Cifra, Decifra, Caveau, Chiavi e Licenza.
// Chiavi e Caveau restano nel browser di chi la usa (localStorage), cifrati: niente server.
export default function SafePQApp() {
  const ref = useRef(null);
  useEffect(() => avviaSafePQ(ref.current), []);
  return <div ref={ref} />;
}
