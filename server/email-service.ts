import { Resend } from 'resend';
import { SYSTEM_FROM_EMAIL } from "./config";

export interface EmailOptions {
  to: string[];
  subject: string;
  html: string;
  cc?: string[];
  replyTo?: string;
  attachments?: { filename: string; content: Buffer }[];
}

export async function sendEmail(options: EmailOptions): Promise<{ success: boolean; error?: string }> {
  try {
    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      console.error("Erro ao enviar email: RESEND_API_KEY não configurado.");
      return { success: false, error: "RESEND_API_KEY não configurado" };
    }

    const client = new Resend(apiKey);

    const result = await client.emails.send({
      from: SYSTEM_FROM_EMAIL,
      to: options.to,
      cc: options.cc,
      subject: options.subject,
      html: options.html,
      replyTo: options.replyTo,
      // Conteúdo em base64 (forma que a API do Resend aceita em qualquer versão do SDK).
      ...(options.attachments && options.attachments.length > 0
        ? { attachments: options.attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })) }
        : {}),
    });

    if (result.error) {
      console.error("Erro ao enviar email:", result.error);
      return { success: false, error: result.error.message };
    }

    return { success: true };
  } catch (error: any) {
    console.error("Erro ao enviar email:", error);
    return { success: false, error: error.message };
  }
}

export async function sendTeamEmail(
  teamEmails: string[],
  professorEmail: string,
  subject: string,
  message: string,
  teamName: string,
  className: string,
  attachments?: { filename: string; content: Buffer }[]
): Promise<{ success: boolean; error?: string }> {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 20px; border-radius: 8px 8px 0 0;">
        <h1 style="color: white; margin: 0; font-size: 24px;">Simula+</h1>
        <p style="color: rgba(255,255,255,0.9); margin: 5px 0 0 0;">Simulador de Marketing no Mercado</p>
      </div>
      
      <div style="background: #f8f9fa; padding: 20px; border: 1px solid #e9ecef;">
        <p style="color: #6c757d; margin: 0 0 10px 0; font-size: 14px;">
          Mensagem para: <strong>${teamName}</strong> | Turma: <strong>${className}</strong>
        </p>
      </div>
      
      <div style="padding: 30px; background: white; border: 1px solid #e9ecef; border-top: none;">
        <h2 style="color: #333; margin: 0 0 20px 0;">${subject}</h2>
        <div style="color: #555; line-height: 1.6;">
          ${message.replace(/\n/g, '<br>')}
        </div>
      </div>
      
      <div style="background: #f8f9fa; padding: 15px 20px; border: 1px solid #e9ecef; border-top: none; border-radius: 0 0 8px 8px;">
        <p style="color: #6c757d; margin: 0; font-size: 12px; text-align: center;">
          Este email foi enviado através da plataforma Simula+.<br>
          Em caso de dúvidas, responda diretamente a este email.
        </p>
      </div>
    </div>
  `;

  return sendEmail({
    to: teamEmails,
    cc: [professorEmail],
    subject: `[Simula+] ${subject}`,
    html,
    replyTo: professorEmail,
    attachments,
  });
}
