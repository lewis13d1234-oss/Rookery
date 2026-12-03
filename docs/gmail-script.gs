// Rookery email relay. Paste this into a new Google Apps Script project while signed in as the sender's Gmail account.
// The shared secret is NOT stored here: set it under Project Settings > Script properties as SECRET.
function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
    if (!secret || d.secret !== secret) return out({ error: 'bad secret' });
    if (!/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(String(d.to))) return out({ error: 'bad address' });
    GmailApp.sendEmail(String(d.to), String(d.subject).replace(/[\r\n]+/g, ' ').slice(0, 200), String(d.text).slice(0, 20000), { name: 'Rookery' });
    return out({ ok: true });
  } catch (err) { return out({ error: String(err) }); }
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
// Run this once from the editor: it asks Google for permission to send mail and sends you a test message.
function authorize() { GmailApp.sendEmail(Session.getActiveUser().getEmail(), 'Rookery relay works', 'The Google script is allowed to send email.'); }
