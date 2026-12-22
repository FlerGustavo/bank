import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@/lib/supabase';
import crypto from 'crypto';

function addMonths(yearMonth: string, offset: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const d = new Date(y, m - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getBaseBillingMonth(date: Date, closingDay: number, isCard: boolean): string {
  let y = date.getFullYear();
  let m = date.getMonth() + 1;
  if (isCard && date.getDate() >= closingDay) {
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function guessCategory(text: string): string {
  const t = text.toLowerCase();
  if (/mercado|supermercado|atacad|feira|acougue/.test(t)) return 'Mercado';
  if (/lanche|pizza|ifood|restaurante|cafe|almoco|janta|burger/.test(t)) return 'Alimentação';
  if (/uber|99|gasolina|combustivel|onibus|estacionamento/.test(t)) return 'Transporte';
  if (/farmacia|remedio|medico|exame|academia|whey|creatina/.test(t)) return 'Saúde';
  if (/netflix|spotify|meli|prime|icloud|assinatura/.test(t)) return 'Assinaturas';
  if (/cinema|bar|festa|jogo|steam|riot/.test(t)) return 'Lazer';
  if (/tenis|roupa|camisa|celular|fone|shopee|mercado livre/.test(t)) return 'Compras';
  return 'Outros';
}

export async function POST(req: Request) {
  try {
    const apiKey = req.headers.get('x-api-key');
    if (!process.env.WHATSAPP_API_KEY || apiKey !== process.env.WHATSAPP_API_KEY) {
      return NextResponse.json({ error: 'Chave de API inválida.' }, { status: 401 });
    }

    const body = await req.json();
    const rawText: string = (body.text || '').trim();
    if (!rawText) {
      return NextResponse.json({ error: 'Mensagem vazia.' }, { status: 400 });
    }

    const supabase = getSupabaseServer();

    // 1. Extrai parcelas (ex: 3x, 10x)
    const instMatch = rawText.match(/(\d+)\s*x\b/i);
    const totalInstallments = instMatch ? Math.max(1, Math.min(48, parseInt(instMatch[1], 10))) : 1;

    // 2. Extrai valor (ex: 48,50 ou 300 ou 120.90)
    const textWithoutInst = rawText.replace(/(\d+)\s*x\b/i, '');
    const amountMatch = textWithoutInst.match(/(\d+(?:[.,]\d{1,2})?)/);
    if (!amountMatch) {
      return NextResponse.json({ error: 'Não encontrei o valor na mensagem. Ex: "mercado 48,50 nubank"' }, { status: 400 });
    }
    const totalAmount = parseFloat(amountMatch[1].replace(',', '.'));
    if (isNaN(totalAmount) || totalAmount <= 0) {
      return NextResponse.json({ error: 'Valor inválido.' }, { status: 400 });
    }

    // 3. Busca contas/cartões cadastrados para tentar casar o nome
    const { data: accounts, error: accErr } = await supabase.from('accounts').select('*');
    if (accErr || !accounts || accounts.length === 0) {
      return NextResponse.json({ error: 'Cadastre pelo menos uma conta ou cartão no app primeiro.' }, { status: 400 });
    }

    const lower = rawText.toLowerCase();
    let matchedAccount = accounts.find((a) => lower.includes(a.name.toLowerCase()));
    if (!matchedAccount) {
      // Se mencionou parcelas, prioriza um cartão; senão pega a primeira conta
      matchedAccount =
        totalInstallments > 1
          ? accounts.find((a) => a.type === 'cartao') || accounts[0]
          : accounts.find((a) => a.type === 'conta') || accounts[0];
    }

    // 4. Limpa a descrição
    let description = textWithoutInst
      .replace(amountMatch[0], '')
      .replace(new RegExp(matchedAccount.name, 'ig'), '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!description) description = 'Gasto via WhatsApp';
    description = description.charAt(0).toUpperCase() + description.slice(1);

    const category = guessCategory(rawText);
    const today = new Date();
    const purchaseDate = today.toISOString().split('T')[0];
    const isCard = matchedAccount.type === 'cartao';
    const baseMonth = getBaseBillingMonth(today, matchedAccount.closing_day || 2, isCard);

    const effectiveInstallments = isCard ? totalInstallments : 1;
    const installmentValue = Number((totalAmount / effectiveInstallments).toFixed(2));
    const groupId = effectiveInstallments > 1 ? crypto.randomUUID() : null;

    const rows = Array.from({ length: effectiveInstallments }, (_, idx) => ({
      description,
      amount: installmentValue,
      type: 'gasto',
      category,
      account_id: matchedAccount.id,
      purchase_date: purchaseDate,
      billing_month: addMonths(baseMonth, idx),
      origin: 'whatsapp',
      installment_current: idx + 1,
      installment_total: effectiveInstallments,
      installment_group_id: groupId,
      paid: !isCard,
    }));

    const { error: insertErr } = await supabase.from('transactions').insert(rows);
    if (insertErr) throw insertErr;

    // 5. Se for conta corrente/débito, desconta do saldo em tempo real
    if (!isCard) {
      const newBalance = Number(matchedAccount.balance) - totalAmount;
      await supabase.from('accounts').update({ balance: newBalance }).eq('id', matchedAccount.id);
    }

    return NextResponse.json({
      ok: true,
      message: `Registrado: ${description} — R$ ${totalAmount.toFixed(2)} (${effectiveInstallments}x) em ${matchedAccount.name} [${category}]`,
      account: matchedAccount.name,
      category,
      installments: effectiveInstallments,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Erro interno' }, { status: 500 });
  }
}