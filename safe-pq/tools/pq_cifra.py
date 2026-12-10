#!/usr/bin/env python3
"""
pq_cifra.py - Cifratura e firma di file resistenti ai computer quantistici.

Schema (ibrido, come fanno oggi Chrome, Cloudflare e Signal):
  * Scambio di chiavi : X25519 (classico) + ML-KEM-768 (post-quantistico, FIPS 203)
  * Derivazione chiave: HKDF-SHA256 sui due segreti condivisi
  * Cifratura dati    : AES-256-GCM (simmetrica, già robusta contro Grover)
  * Firma digitale    : ML-DSA-65 (post-quantistica, FIPS 204)
  * Chiavi private    : protette da password con scrypt + AES-256-GCM

Il file resta al sicuro finché ALMENO UNO dei due algoritmi di scambio
(X25519 o ML-KEM) non viene violato.

Requisiti: Python 3.10+ e  pip install "cryptography>=46"

Uso:
  python pq_cifra.py genera-chiavi mario
  python pq_cifra.py cifra   --a luca.pub --firma mario.key documento.pdf documento.pdf.pqc
  python pq_cifra.py decifra --chiave luca.key --mittente mario.pub documento.pdf.pqc documento.pdf
"""

import argparse
import base64
import getpass
import json
import os
import struct
import sys

from cryptography.exceptions import InvalidSignature, InvalidTag
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import mldsa, mlkem, x25519
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

MAGIC = b"PQC1"
VERSIONE_CHIAVI = "pq-cifra-v1"
RAW = serialization.Encoding.Raw
RAW_PUB = serialization.PublicFormat.Raw


# --------------------------------------------------------------------------- #
#  Utilità                                                                    #
# --------------------------------------------------------------------------- #
def b64(dati: bytes) -> str:
    return base64.b64encode(dati).decode()


def unb64(testo: str) -> bytes:
    return base64.b64decode(testo)


def impacchetta(*campi: bytes) -> bytes:
    """Concatena campi binari con prefisso di lunghezza (4 byte)."""
    return b"".join(struct.pack(">I", len(c)) + c for c in campi)


def spacchetta(dati: bytes, n: int) -> tuple[list[bytes], bytes]:
    """Legge n campi con prefisso di lunghezza; restituisce (campi, resto)."""
    campi, pos = [], 0
    for _ in range(n):
        if pos + 4 > len(dati):
            raise ValueError("file troncato o non valido")
        (lung,) = struct.unpack(">I", dati[pos:pos + 4])
        pos += 4
        if pos + lung > len(dati):
            raise ValueError("file troncato o non valido")
        campi.append(dati[pos:pos + lung])
        pos += lung
    return campi, dati[pos:]


def errore(msg: str) -> None:
    print(f"ERRORE: {msg}", file=sys.stderr)
    sys.exit(1)


# --------------------------------------------------------------------------- #
#  Gestione chiavi                                                            #
# --------------------------------------------------------------------------- #
def chiave_da_password(password: str, sale: bytes) -> bytes:
    return Scrypt(salt=sale, length=32, n=2**17, r=8, p=1).derive(password.encode())


def genera_chiavi(nome: str) -> None:
    x_priv = x25519.X25519PrivateKey.generate()
    kem_priv = mlkem.MLKEM768PrivateKey.generate()
    dsa_priv = mldsa.MLDSA65PrivateKey.generate()

    pubblica = {
        "versione": VERSIONE_CHIAVI,
        "nome": nome,
        "x25519": b64(x_priv.public_key().public_bytes(RAW, RAW_PUB)),
        "mlkem768": b64(kem_priv.public_key().public_bytes_raw()),
        "mldsa65": b64(dsa_priv.public_key().public_bytes_raw()),
    }
    segreti = json.dumps({
        "x25519": b64(x_priv.private_bytes_raw()),
        "mlkem768": b64(kem_priv.private_bytes_raw()),   # seed da 64 byte
        "mldsa65": b64(dsa_priv.private_bytes_raw()),    # seed da 32 byte
    }).encode()

    password = getpass.getpass("Password per proteggere la chiave privata: ")
    if password != getpass.getpass("Ripeti la password: "):
        errore("le password non coincidono")
    if len(password) < 10:
        errore("usa una password di almeno 10 caratteri")

    sale, nonce = os.urandom(16), os.urandom(12)
    k = chiave_da_password(password, sale)
    privata = {
        "versione": VERSIONE_CHIAVI,
        "nome": nome,
        "pubblica": pubblica,
        "sale": b64(sale),
        "nonce": b64(nonce),
        "cifrato": b64(AESGCM(k).encrypt(nonce, segreti, nome.encode())),
    }

    for percorso in (f"{nome}.pub", f"{nome}.key"):
        if os.path.exists(percorso):
            errore(f"{percorso} esiste già: non lo sovrascrivo")

    with open(f"{nome}.pub", "w") as f:
        json.dump(pubblica, f, indent=2)
    fd = os.open(f"{nome}.key", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump(privata, f, indent=2)

    print(f"Creati {nome}.pub (da condividere) e {nome}.key (da tenere segreta).")


def carica_pubblica(percorso: str) -> dict:
    with open(percorso) as f:
        d = json.load(f)
    if d.get("versione") != VERSIONE_CHIAVI:
        errore(f"{percorso}: formato chiave non riconosciuto")
    return {
        "nome": d["nome"],
        "x25519": x25519.X25519PublicKey.from_public_bytes(unb64(d["x25519"])),
        "mlkem768": mlkem.MLKEM768PublicKey.from_public_bytes(unb64(d["mlkem768"])),
        "mldsa65": mldsa.MLDSA65PublicKey.from_public_bytes(unb64(d["mldsa65"])),
        "raw": unb64(d["x25519"]) + unb64(d["mlkem768"]),
    }


def carica_privata(percorso: str) -> dict:
    with open(percorso) as f:
        d = json.load(f)
    if d.get("versione") != VERSIONE_CHIAVI:
        errore(f"{percorso}: formato chiave non riconosciuto")
    password = getpass.getpass(f"Password per {percorso}: ")
    k = chiave_da_password(password, unb64(d["sale"]))
    try:
        segreti = json.loads(AESGCM(k).decrypt(unb64(d["nonce"]), unb64(d["cifrato"]),
                                               d["nome"].encode()))
    except InvalidTag:
        errore("password errata o file chiave alterato")
    pub = d["pubblica"]
    return {
        "nome": d["nome"],
        "x25519": x25519.X25519PrivateKey.from_private_bytes(unb64(segreti["x25519"])),
        "mlkem768": mlkem.MLKEM768PrivateKey.from_seed_bytes(unb64(segreti["mlkem768"])),
        "mldsa65": mldsa.MLDSA65PrivateKey.from_seed_bytes(unb64(segreti["mldsa65"])),
        "raw": unb64(pub["x25519"]) + unb64(pub["mlkem768"]),
    }


# --------------------------------------------------------------------------- #
#  Scambio di chiavi ibrido                                                   #
# --------------------------------------------------------------------------- #
def deriva_chiave(ss_classico: bytes, ss_pq: bytes, contesto: bytes) -> bytes:
    """Combina i due segreti: serve violarli ENTRAMBI per ottenere la chiave."""
    return HKDF(algorithm=hashes.SHA256(), length=32, salt=None,
                info=b"pq-cifra-v1|X25519+MLKEM768|" + contesto
                ).derive(ss_classico + ss_pq)


# --------------------------------------------------------------------------- #
#  Cifratura / decifratura                                                    #
# --------------------------------------------------------------------------- #
def cifra(dest_pub: str, mitt_key: str, ingresso: str, uscita: str) -> None:
    dest = carica_pubblica(dest_pub)
    mitt = carica_privata(mitt_key)
    with open(ingresso, "rb") as f:
        dati = f.read()

    # 1) X25519 con chiave effimera
    eph = x25519.X25519PrivateKey.generate()
    eph_pub = eph.public_key().public_bytes(RAW, RAW_PUB)
    ss_classico = eph.exchange(dest["x25519"])

    # 2) ML-KEM-768: incapsula un segreto per il destinatario
    ss_pq, kem_ct = dest["mlkem768"].encapsulate()

    # 3) Chiave AES legata a tutti i parametri dello scambio
    contesto = eph_pub + kem_ct + dest["raw"]
    chiave = deriva_chiave(ss_classico, ss_pq, contesto)

    # 4) AES-256-GCM; l'intestazione è autenticata come dati associati
    nonce = os.urandom(12)
    intestazione = MAGIC + impacchetta(mitt["nome"].encode(), eph_pub, kem_ct, nonce)
    cifrato = AESGCM(chiave).encrypt(nonce, dati, intestazione)

    # 5) Firma ML-DSA-65 su intestazione + cifrato
    corpo = intestazione + impacchetta(cifrato)
    firma = mitt["mldsa65"].sign(corpo)

    with open(uscita, "wb") as f:
        f.write(corpo + impacchetta(firma))
    print(f"Cifrato e firmato: {uscita} ({len(dati)} byte in chiaro).")


def decifra(dest_key: str, mitt_pub: str, ingresso: str, uscita: str) -> None:
    dest = carica_privata(dest_key)
    mitt = carica_pubblica(mitt_pub)
    with open(ingresso, "rb") as f:
        dati = f.read()
    if not dati.startswith(MAGIC):
        errore("non è un file pq-cifra")

    try:
        (nome, eph_pub, kem_ct, nonce), resto = spacchetta(dati[len(MAGIC):], 4)
        (cifrato,), resto = spacchetta(resto, 1)
        (firma,), resto = spacchetta(resto, 1)
    except ValueError as e:
        errore(str(e))
    if resto:
        errore("dati estranei in coda al file")

    # 1) Prima di tutto verifica la firma del mittente
    corpo = dati[: len(dati) - 4 - len(firma)]
    try:
        mitt["mldsa65"].verify(firma, corpo)
    except InvalidSignature:
        errore("FIRMA NON VALIDA: il file non proviene da questo mittente o è stato alterato")

    # 2) Ricostruisci i due segreti e la chiave
    ss_classico = dest["x25519"].exchange(x25519.X25519PublicKey.from_public_bytes(eph_pub))
    ss_pq = dest["mlkem768"].decapsulate(kem_ct)
    chiave = deriva_chiave(ss_classico, ss_pq, eph_pub + kem_ct + dest["raw"])

    intestazione = MAGIC + impacchetta(nome, eph_pub, kem_ct, nonce)
    try:
        chiaro = AESGCM(chiave).decrypt(nonce, cifrato, intestazione)
    except InvalidTag:
        errore("impossibile decifrare: il file non è destinato a questa chiave")

    with open(uscita, "wb") as f:
        f.write(chiaro)
    print(f"Firma di '{mitt['nome']}' verificata. Decifrato: {uscita} ({len(chiaro)} byte).")


# --------------------------------------------------------------------------- #
#  Riga di comando                                                            #
# --------------------------------------------------------------------------- #
def main() -> None:
    p = argparse.ArgumentParser(description="Cifratura file post-quantistica (ML-KEM + ML-DSA)")
    sub = p.add_subparsers(dest="cmd", required=True)

    g = sub.add_parser("genera-chiavi", help="crea NOME.pub e NOME.key")
    g.add_argument("nome")

    c = sub.add_parser("cifra", help="cifra e firma un file")
    c.add_argument("--a", required=True, help="chiave pubblica del destinatario (.pub)")
    c.add_argument("--firma", required=True, help="tua chiave privata (.key)")
    c.add_argument("ingresso")
    c.add_argument("uscita")

    d = sub.add_parser("decifra", help="verifica la firma e decifra un file")
    d.add_argument("--chiave", required=True, help="tua chiave privata (.key)")
    d.add_argument("--mittente", required=True, help="chiave pubblica del mittente (.pub)")
    d.add_argument("ingresso")
    d.add_argument("uscita")

    a = p.parse_args()
    if a.cmd == "genera-chiavi":
        genera_chiavi(a.nome)
    elif a.cmd == "cifra":
        cifra(a.a, a.firma, a.ingresso, a.uscita)
    else:
        decifra(a.chiave, a.mittente, a.ingresso, a.uscita)


if __name__ == "__main__":
    main()
