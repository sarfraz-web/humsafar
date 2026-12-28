// Numeric six-digit boarding tickets only. QR version 1, level L, mask 0.
export function ticketMatrix(code: string) {
  if (!/^[0-9]{6}$/.test(code)) throw Error("Expected six digits");
  const bits = (n: number, size: number) => n.toString(2).padStart(size, "0");
  const payload =
    "0001" +
    bits(6, 10) +
    bits(Number(code.slice(0, 3)), 10) +
    bits(Number(code.slice(3)), 10) +
    "000000";
  const data = Array.from({ length: 19 }, (_, i) =>
    i < 5 ? parseInt(payload.slice(8 * i, 8 * i + 8), 2) : i % 2 ? 236 : 17,
  );
  function multiply(a: number, b: number) {
    let product = 0;
    while (b) {
      if (b & 1) product ^= a;
      b >>= 1;
      a = (a << 1) ^ (a & 128 ? 285 : 0);
    }
    return product;
  }
  const divisor = [127, 122, 154, 164, 11, 68, 117];
  const parity = Array<number>(7).fill(0);
  for (const byte of data) {
    const factor = byte ^ parity[0];
    for (let i = 0; i < 7; i++)
      parity[i] = (parity[i + 1] ?? 0) ^ multiply(divisor[i], factor);
  }
  const stream = [...data, ...parity].map((v) => bits(v, 8)).join("");
  const m = Array.from({ length: 21 }, () => Array<number>(21).fill(-1));
  for (const [cx, cy] of [
    [3, 3],
    [17, 3],
    [3, 17],
  ]) {
    for (let y = 0; y < 21; y++)
      for (let x = 0; x < 21; x++) {
        const d = Math.max(Math.abs(y - cy), Math.abs(x - cx));
        if (d <= 4) m[y][x] = Number(d !== 2 && d !== 4);
      }
  }
  for (let i = 8; i <= 12; i++) m[i][6] = m[6][i] = 1 - (i % 2);
  const format = 0x77c4;
  for (let i = 0; i < 15; i++) {
    const bit = (format >> i) & 1;
    if (i < 8) m[i < 6 ? i : i + 1][8] = bit;
    else m[8][i === 8 ? 7 : 14 - i] = bit;
    if (i < 8) m[8][20 - i] = bit;
    else m[i + 6][8] = bit;
  }
  m[13][8] = 1;
  let offset = 0,
    up = true;
  for (let col = 20; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let row = 0; row < 21; row++) {
      const y = up ? 20 - row : row;
      for (let x = col; x >= col - 1; x--) {
        if (m[y][x] === -1)
          m[y][x] = Number(stream[offset++]) ^ Number((x + y) % 2 === 0);
      }
    }
    up = !up;
  }
  return m;
}
