// Minimal SMTP over implicit TLS (port 465). Without SMTP_HOST the code is printed to the server log.
import tls from 'node:tls';

export const mailer = { send };

async function send(to, subject, text) {
  const { SMTP_HOST: host, SMTP_PORT = '465', SMTP_USER: user, SMTP_PASS: pass } = process.env;
  const from = process.env.SMTP_FROM || user;
  if (!host) return console.log(`[mail not configured] to=${to} | ${subject} | ${text}`);
  if (/[\r\n<>]/.test(to)) throw new Error('bad address');
  const socket = tls.connect({ host, port: Number(SMTP_PORT), servername: host });
  socket.setEncoding('utf8');
  socket.setTimeout(15000, () => socket.destroy(new Error('smtp timeout')));
  let buffer = '', wake;
  socket.on('data', d => { buffer += d; wake?.(); });
  socket.on('error', () => wake?.());
  socket.on('close', () => wake?.());
  const reply = async expect => {
    for (;;) {
      const done = buffer.match(/^(\d{3}) .*\r\n/m);
      if (done) { buffer = ''; if (done[1][0] !== expect) throw new Error('smtp ' + done[1]); return; }
      if (socket.destroyed) throw new Error('smtp closed');
      await new Promise(r => { wake = r; });
    }
  };
  const say = async (line, expect) => { socket.write(line + '\r\n'); await reply(expect); };
  try {
    await reply('2');
    await say('EHLO masareefy', '2');
    await say('AUTH PLAIN ' + Buffer.from(`\0${user}\0${pass}`).toString('base64'), '2');
    await say(`MAIL FROM:<${from}>`, '2');
    await say(`RCPT TO:<${to}>`, '2');
    await say('DATA', '3');
    const body = Buffer.from(text).toString('base64').replace(/.{76}/g, '$&\r\n');
    await say(`From: Masareefy <${from}>\r\nTo: <${to}>\r\nSubject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${body}\r\n.`, '2');
    socket.write('QUIT\r\n');
  } finally { socket.end(); }
}
