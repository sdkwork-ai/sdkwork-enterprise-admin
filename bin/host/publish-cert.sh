#!/bin/sh
# Publish a Let's Encrypt lineage into the canonical certificate
# inventory (CERTIFICATE_SPEC.md §2/§6.4) and reload nginx.
#
# Usage (on the api.aidaxuesheng.com edge, as root via sudo):
#   publish-cert.sh [lineage-dir]
# Repository source: bin/host/publish-cert.sh (MODULE_BIN_SPEC.md §2.1); install as
# /usr/local/bin/sdkwork-publish-aidaxuesheng-cert.sh on the edge host.
# Default lineage: /etc/letsencrypt/live/enterprise-admin-aidaxuesheng-com
#
# Certbot deploy hook: /etc/letsencrypt/renewal-hooks/deploy/
# sdkwork-aidaxuesheng-com.sh calls this script for renewed lineages.
set -eu

LINEAGE="${1:-/etc/letsencrypt/live/enterprise-admin-aidaxuesheng-com}"
ROOT="/etc/sdkwork/certs/aidaxuesheng.com"

for f in cert.pem chain.pem fullchain.pem privkey.pem; do
    [ -f "$LINEAGE/$f" ] || { echo "missing $LINEAGE/$f" >&2; exit 1; }
done

FP=$(openssl x509 -in "$LINEAGE/cert.pem" -noout -fingerprint -sha256 | cut -d= -f2 | tr -d ':' | tr 'A-F' 'a-f')
TS=$(date -u +%Y%m%dT%H%M%SZ)
GEN="${TS}-$(printf '%s' "$FP" | cut -c1-8)"
DIR="$ROOT/versions/$GEN"

install -d -m 0755 "$ROOT/versions"
install -d -m 0750 "$DIR"
cp -aL "$LINEAGE/cert.pem" "$DIR/cert.pem"
cp -aL "$LINEAGE/chain.pem" "$DIR/chain.pem"
cp -aL "$LINEAGE/fullchain.pem" "$DIR/fullchain.pem"
cp -aL "$LINEAGE/privkey.pem" "$DIR/privkey.pem"
chmod 0644 "$DIR/cert.pem" "$DIR/chain.pem" "$DIR/fullchain.pem"
chmod 0640 "$DIR/privkey.pem"
# CERTIFICATE_SPEC.md §2.3: inventory is root:sdkwork (0750 dirs, 0640 key).
# PORTABILITY:target-linux — this publisher runs on the Linux edge host (install/systemctl).
if getent group sdkwork >/dev/null; then
    chgrp sdkwork "$ROOT" "$ROOT/versions" "$DIR" \
        "$DIR/cert.pem" "$DIR/chain.pem" "$DIR/fullchain.pem" "$DIR/privkey.pem"
    chmod 0750 "$ROOT" "$ROOT/versions"
fi

python3 - "$ROOT" "$GEN" "$LINEAGE" "$FP" <<'PY'
import subprocess, json, pathlib, datetime, sys
root, gen, lineage, fp = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
out = subprocess.check_output(["openssl","x509","-in",str(pathlib.Path(lineage)/"cert.pem"),
    "-noout","-dates","-serial","-issuer","-ext","subjectAltName"], text=True, stderr=subprocess.DEVNULL)
fields = {}
sans = []
for line in out.splitlines():
    if "=" in line and not line.startswith(" "):
        k, v = line.split("=", 1); fields[k.strip()] = v.strip()
    if "DNS:" in line:
        sans += [p.strip().replace("DNS:", "") for p in line.split(",") if "DNS:" in p]
def iso(s):
    return datetime.datetime.strptime(s.strip(), "%b %d %H:%M:%S %Y %Z").replace(tzinfo=datetime.timezone.utc)
nb, na = iso(fields["notBefore"]), iso(fields["notAfter"])
keytext = subprocess.check_output(["openssl","pkey","-in",str(pathlib.Path(lineage)/"privkey.pem"),
    "-text","-noout"], text=True, stderr=subprocess.DEVNULL)
algo = "ecdsa-p256" if ("prime256v1" in keytext or "P-256" in keytext or "ASN1 OID" in keytext) else "rsa-2048"
meta = {
    "schemaVersion": 1,
    "coverageKey": "aidaxuesheng.com",
    "sans": sans,
    "wildcards": [s for s in sans if s.startswith("*.")],
    "source": "acme",
    "ca": fields.get("issuer", "Let's Encrypt"),
    "acmeProfile": "letsencrypt",
    "keyAlgorithm": algo,
    "serial": (fields.get("serial") or "").lower() or None,
    "fingerprintSha256": fp,
    "notBefore": nb.strftime("%Y-%m-%dT%H:%M:%SZ"),
    "notAfter": na.strftime("%Y-%m-%dT%H:%M:%SZ"),
    "issuedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "generation": gen,
    "renewAfter": (na - datetime.timedelta(days=30)).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "owner": ("sdkwork shared wildcard edge (aidaxuesheng.com)" if "wildcard" in lineage
              else "sdkwork-enterprise-admin edge (aidaxuesheng.com)"),
    "reloadHook": "systemctl reload nginx",
}
(root/"meta.json").write_text(json.dumps(meta, indent=2) + "\n")
print("meta sans:", sans, "algo:", algo)
PY

ln -sfn "versions/$GEN" "$ROOT/current.tmp"
mv -Tf "$ROOT/current.tmp" "$ROOT/current"

nginx -t && systemctl reload nginx
echo "published $GEN from $LINEAGE; nginx reloaded"
openssl x509 -in "$ROOT/fullchain.pem" -noout -issuer -enddate -ext subjectAltName
