'use client';

import React, { startTransition, useEffect, useMemo, useState } from 'react';
import { getSupabaseClient } from '@/lib/supabase';
import {
  LayoutDashboard,
  Receipt,
  TrendingUp,
  Target,
  Wallet,
  Plus,
  Trash2,
  Sparkles,
  MessageSquare,
  CheckCircle2,
  CreditCard,
  ArrowRight,
  RefreshCw,
  X,
  Tag,
} from 'lucide-react';

type Account = {
  id: string;
  name: string;
  type: 'conta' | 'cartao';
  balance: number;
  credit_limit: number;
  closing_day: number;
  due_day: number;
};

type Transaction = {
  id: string;
  description: string;
  amount: number;
  type: 'gasto' | 'pagamento_fatura';
  category: string;
  account_id: string;
  purchase_date: string;
  billing_month: string;
  origin: 'app' | 'whatsapp';
  installment_current: number;
  installment_total: number;
  installment_group_id: string | null;
  paid: boolean;
};

type Investment = {
  id: string;
  name: string;
  asset_class: 'cofrinho' | 'fii' | 'acao' | 'tesouro';
  current_value: number;
  cdi_rate: number;
  ceiling_amount: number;
  shares: number;
  avg_price: number;
  monthly_dividend: number;
};

type Goal = {
  id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
};

type Category = { id: string; name: string };
type RiskProfile = 'conservador' | 'moderado' | 'arrojado';
type Tab = 'geral' | 'gastos' | 'investimentos' | 'metas' | 'contas';

const fmt = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0);

const currentMonthStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const addMonths = (ym: string, offset: number) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function FinancasPage() {
  const [tab, setTab] = useState<Tab>('geral');
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState('');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [riskProfile, setRiskProfile] = useState<RiskProfile>('moderado');

  // Modal de novo gasto
  const [showTxModal, setShowTxModal] = useState(false);
  const [txDesc, setTxDesc] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txAccount, setTxAccount] = useState('');
  const [txCat, setTxCat] = useState('Outros');
  const [txInst, setTxInst] = useState('1');

  // Formulários rápidos
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<'conta' | 'cartao'>('conta');
  const [accBalance, setAccBalance] = useState('');
  const [accLimit, setAccLimit] = useState('');
  const [accClose, setAccClose] = useState('2');
  const [accDue, setAccDue] = useState('11');

  const [invName, setInvName] = useState('');
  const [invClass, setInvClass] = useState<'cofrinho' | 'fii' | 'acao' | 'tesouro'>('cofrinho');
  const [invValue, setInvValue] = useState('');
  const [invCdi, setInvCdi] = useState('120');
  const [invCeiling, setInvCeiling] = useState('10000');
  const [invShares, setInvShares] = useState('');
  const [invDiv, setInvDiv] = useState('');

  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');

  const [newCat, setNewCat] = useState('');

  // Simulador WhatsApp real (chama /api/ingest/whatsapp)
  const [waMsg, setWaMsg] = useState('');
  const [waKey, setWaKey] = useState('');
  const [waFeedback, setWaFeedback] = useState('');

  async function loadAll() {
    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const [a, t, i, g, c, s] = await Promise.all([
        supabase.from('accounts').select('*').order('created_at', { ascending: true }),
        supabase.from('transactions').select('*').order('purchase_date', { ascending: false }),
        supabase.from('investments').select('*').order('created_at', { ascending: true }),
        supabase.from('goals').select('*').order('created_at', { ascending: true }),
        supabase.from('categories').select('*').order('name', { ascending: true }),
        supabase.from('app_settings').select('*').eq('id', 1).single(),
      ]);

      if (a.data) {
        setAccounts(a.data);
        if (!txAccount && a.data.length > 0) setTxAccount(a.data[0].id);
      }
      if (t.data) setTransactions(t.data);
      if (i.data) setInvestments(i.data);
      if (g.data) setGoals(g.data);
      if (c.data) setCategories(c.data);
      if (s.data?.risk_profile) setRiskProfile(s.data.risk_profile);
    } catch (error) {
      console.error('Erro ao carregar dados do Supabase:', error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    startTransition(() => setMonth(currentMonthStr()));
    loadAll();
    const savedKey = typeof window !== 'undefined' ? sessionStorage.getItem('wa_key') : '';
    if (savedKey) setWaKey(savedKey);
  }, []);

  // Cálculos em tempo real (sem frescura de salário/receita)
  const freeDebitBalance = useMemo(
    () => accounts.filter((a) => a.type === 'conta').reduce((s, a) => s + Number(a.balance), 0),
    [accounts]
  );

  const totalInvested = useMemo(
    () => investments.reduce((s, i) => s + Number(i.current_value), 0),
    [investments]
  );

  const openInvoicesTotal = useMemo(
    () =>
      transactions
        .filter((t) => !t.paid && t.billing_month === month)
        .reduce((s, t) => s + Number(t.amount), 0),
    [transactions, month]
  );

  const allUnpaidCardDebt = useMemo(
    () => transactions.filter((t) => !t.paid).reduce((s, t) => s + Number(t.amount), 0),
    [transactions]
  );

  const totalPatrimony = freeDebitBalance + totalInvested;
  const netRealBalance = totalPatrimony - allUnpaidCardDebt;

  const estimatedMonthlyDividends = useMemo(
    () =>
      investments
        .filter((i) => i.asset_class === 'fii' || i.asset_class === 'acao')
        .reduce((s, i) => s + Number(i.shares) * Number(i.monthly_dividend), 0),
    [investments]
  );

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.billing_month === month),
    [transactions, month]
  );

  // Radar Financeiro Inteligente
  const recommendation = useMemo(() => {
    const debitAccounts = accounts.filter((a) => a.type === 'conta' && Number(a.balance) > 0);
    const primaryDebit = debitAccounts.sort((a, b) => Number(b.balance) - Number(a.balance))[0];

    if (freeDebitBalance <= 0) {
      return {
        title: 'Sem saldo livre parado no débito',
        detail: 'Todo seu dinheiro está alocado ou sua conta corrente está zerada. Nenhuma movimentação urgente agora.',
        actionLabel: null as string | null,
        targetInvestment: null as Investment | null,
        sourceAccount: null as Account | null,
        amount: 0,
      };
    }

    // 1. Prioridade máxima: garantir cobertura da fatura aberta do mês
    if (openInvoicesTotal > 0 && freeDebitBalance <= openInvoicesTotal) {
      const turbo = investments
        .filter((i) => i.asset_class === 'cofrinho')
        .sort((a, b) => Number(b.cdi_rate) - Number(a.cdi_rate))[0];

      return {
        title: `Proteja ${fmt(freeDebitBalance)} para a fatura (${fmt(openInvoicesTotal)})`,
        detail: turbo
          ? `Você tem fatura em aberto neste mês. Não trave esse valor em Bolsa: deixe rendendo com liquidez diária em ${turbo.name} (${turbo.cdi_rate}% CDI) até o vencimento.`
          : 'Você tem fatura em aberto neste mês. Segure esse dinheiro no débito ou crie um cofrinho de liquidez diária até pagar 100% da fatura.',
        actionLabel: turbo ? `Aplicar ${fmt(freeDebitBalance)} em ${turbo.name}` : null,
        targetInvestment: turbo || null,
        sourceAccount: primaryDebit || null,
        amount: freeDebitBalance,
      };
    }

    const surplus = Math.max(0, freeDebitBalance - openInvoicesTotal);

    // 2. Cofrinho turbinado abaixo do teto
    const bestCofrinho = investments
      .filter((i) => i.asset_class === 'cofrinho' && (Number(i.ceiling_amount) === 0 || Number(i.current_value) < Number(i.ceiling_amount)))
      .sort((a, b) => Number(b.cdi_rate) - Number(a.cdi_rate))[0];

    if (riskProfile === 'conservador' || (riskProfile === 'moderado' && bestCofrinho && Number(bestCofrinho.cdi_rate) >= 115 && surplus < 150)) {
      if (bestCofrinho) {
        return {
          title: `Aproveite ${fmt(surplus)} livres em ${bestCofrinho.name} (${bestCofrinho.cdi_rate}% CDI)`,
          detail: `Sua fatura do mês já está coberta. Esse saldo parado no débito rende zero — jogando no ${bestCofrinho.name}, ele passa a render diariamente sem risco de queda.`,
          actionLabel: `Mover ${fmt(surplus)} para ${bestCofrinho.name}`,
          targetInvestment: bestCofrinho,
          sourceAccount: primaryDebit || null,
          amount: surplus,
        };
      }
    }

    // 3. Perfil arrojado ou moderado com sobra para Bolsa/FIIs
    const fiiOrStock = investments.find((i) => i.asset_class === 'fii' || i.asset_class === 'acao');
    if ((riskProfile === 'arrojado' || riskProfile === 'moderado') && surplus >= 10) {
      return {
        title: `Você tem ${fmt(surplus)} livres após cobrir faturas`,
        detail:
          riskProfile === 'arrojado'
            ? `No perfil Arrojado, esse valor pode ir direto para comprar novas cotas de FIIs ou Ações${fiiOrStock ? ` (ex.: reforçar ${fiiOrStock.name})` : ''} buscando dividendos mensais e longo prazo.`
            : `No perfil Moderado, vale dividir: manter o grosso em Renda Fixa CDI/IPCA+ e usar esses ${fmt(surplus)} para testar ou reforçar cotas de FIIs${fiiOrStock ? ` como ${fiiOrStock.name}` : ''}.`,
        actionLabel: fiiOrStock ? `Aportar ${fmt(surplus)} em ${fiiOrStock.name}` : bestCofrinho ? `Aplicar ${fmt(surplus)} em ${bestCofrinho.name}` : null,
        targetInvestment: fiiOrStock || bestCofrinho || null,
        sourceAccount: primaryDebit || null,
        amount: surplus,
      };
    }

    return {
      title: `${fmt(surplus)} livres para investir`,
      detail: 'Cadastre seus cofrinhos CDI ou FIIs na aba Investimentos para o Radar sugerir o destino exato em 1 clique.',
      actionLabel: null,
      targetInvestment: null,
      sourceAccount: null,
      amount: 0,
    };
  }, [accounts, investments, freeDebitBalance, openInvoicesTotal, riskProfile]);

  async function applyRecommendation() {
    if (!recommendation.sourceAccount || !recommendation.targetInvestment || recommendation.amount <= 0) return;
    const moveAmount = Math.min(Number(recommendation.sourceAccount.balance), recommendation.amount);
    if (moveAmount <= 0) return;

    try {
      const supabase = getSupabaseClient();
      await supabase
        .from('accounts')
        .update({ balance: Number(recommendation.sourceAccount.balance) - moveAmount })
        .eq('id', recommendation.sourceAccount.id);

      await supabase
        .from('investments')
        .update({ current_value: Number(recommendation.targetInvestment.current_value) + moveAmount })
        .eq('id', recommendation.targetInvestment.id);

      await loadAll();
    } catch (error) {
      console.error('Erro ao aplicar recomendação:', error);
    }
  }

  async function updateRiskProfile(profile: RiskProfile) {
    try {
      const supabase = getSupabaseClient();
      setRiskProfile(profile);
      await supabase.from('app_settings').upsert({ id: 1, risk_profile: profile });
    } catch (error) {
      console.error('Erro ao atualizar perfil de risco:', error);
    }
  }

  // Criar gasto + parcelamento automático + débito em tempo real
  async function handleAddTx(e: React.FormEvent) {
    e.preventDefault();
    try {
      const supabase = getSupabaseClient();
      const amount = parseFloat(txAmount.replace(',', '.'));
      if (!txDesc.trim() || isNaN(amount) || amount <= 0 || !txAccount) return;

      const acc = accounts.find((a) => a.id === txAccount);
      if (!acc) return;

      const isCard = acc.type === 'cartao';
      const totalInst = isCard ? Math.max(1, parseInt(txInst, 10) || 1) : 1;
      const today = new Date();
      const purchaseDate = today.toISOString().split('T')[0];

      let y = today.getFullYear();
      let m = today.getMonth() + 1;
      if (isCard && today.getDate() >= (acc.closing_day || 2)) {
        m += 1;
        if (m > 12) {
          m = 1;
          y += 1;
        }
      }
      const baseMonth = `${y}-${String(m).padStart(2, '0')}`;
      const partValue = Number((amount / totalInst).toFixed(2));
      const groupId = totalInst > 1 ? crypto.randomUUID() : null;

      const rows = Array.from({ length: totalInst }, (_, idx) => ({
        description: txDesc.trim(),
        amount: partValue,
        type: 'gasto',
        category: txCat,
        account_id: acc.id,
        purchase_date: purchaseDate,
        billing_month: addMonths(baseMonth, idx),
        origin: 'app',
        installment_current: idx + 1,
        installment_total: totalInst,
        installment_group_id: groupId,
        paid: !isCard,
      }));

      await supabase.from('transactions').insert(rows);

      if (!isCard) {
        await supabase
          .from('accounts')
          .update({ balance: Number(acc.balance) - amount })
          .eq('id', acc.id);
      }

      setTxDesc('');
      setTxAmount('');
      setTxInst('1');
      setShowTxModal(false);
      await loadAll();
    } catch (error) {
      console.error('Erro ao adicionar gasto:', error);
    }
  }

  // Excluir gasto com estorno automático na conta corrente ou parcelamento inteiro
  async function handleDeleteTx(tx: Transaction) {
    try {
      const supabase = getSupabaseClient();
      const acc = accounts.find((a) => a.id === tx.account_id);

      if (tx.installment_total > 1 && tx.installment_group_id) {
        const deleteAll = window.confirm(
          `Esse gasto faz parte de ${tx.installment_total} parcelas.\n\nOK = Excluir TODAS as parcelas\nCancelar = Excluir só esta (${tx.installment_current}/${tx.installment_total})`
        );
        if (deleteAll) {
          await supabase.from('transactions').delete().eq('installment_group_id', tx.installment_group_id);
        } else {
          await supabase.from('transactions').delete().eq('id', tx.id);
        }
      } else {
        await supabase.from('transactions').delete().eq('id', tx.id);
        if (acc && acc.type === 'conta') {
          await supabase
            .from('accounts')
            .update({ balance: Number(acc.balance) + Number(tx.amount) })
            .eq('id', acc.id);
        }
      }
      await loadAll();
    } catch (error) {
      console.error('Erro ao excluir gasto:', error);
    }
  }

  // Pagar fatura de um cartão no mês selecionado
  async function handlePayInvoice(cardId: string, invoiceAmount: number) {
    if (invoiceAmount <= 0) return;
    try {
      const supabase = getSupabaseClient();
      const debitAccounts = accounts.filter((a) => a.type === 'conta');
      if (debitAccounts.length === 0) {
        alert('Cadastre uma conta corrente primeiro para debitar o pagamento da fatura.');
        return;
      }
      const payer = debitAccounts[0];
      if (!window.confirm(`Pagar fatura de ${fmt(invoiceAmount)} usando o saldo de "${payer.name}"?`)) return;

      await supabase
        .from('transactions')
        .update({ paid: true })
        .eq('account_id', cardId)
        .eq('billing_month', month)
        .eq('paid', false);

      await supabase
        .from('accounts')
        .update({ balance: Number(payer.balance) - invoiceAmount })
        .eq('id', payer.id);

      await loadAll();
    } catch (error) {
      console.error('Erro ao pagar fatura:', error);
    }
  }

  // Contas e Cartões
  async function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    try {
      const supabase = getSupabaseClient();
      if (!accName.trim()) return;
      await supabase.from('accounts').insert({
        name: accName.trim(),
        type: accType,
        balance: accType === 'conta' ? parseFloat(accBalance.replace(',', '.')) || 0 : 0,
        credit_limit: accType === 'cartao' ? parseFloat(accLimit.replace(',', '.')) || 0 : 0,
        closing_day: parseInt(accClose, 10) || 2,
        due_day: parseInt(accDue, 10) || 11,
      });
      setAccName('');
      setAccBalance('');
      setAccLimit('');
      await loadAll();
    } catch (error) {
      console.error('Erro ao adicionar conta:', error);
    }
  }

  async function handleUpdateBalance(acc: Account) {
    try {
      const supabase = getSupabaseClient();
      const val = window.prompt(`Novo saldo real em ${acc.name}:`, String(acc.balance));
      if (val === null) return;
      const parsed = parseFloat(val.replace(',', '.'));
      if (isNaN(parsed)) return;
      await supabase.from('accounts').update({ balance: parsed }).eq('id', acc.id);
      await loadAll();
    } catch (error) {
      console.error('Erro ao atualizar saldo:', error);
    }
  }

  async function handleDeleteAccount(id: string) {
    try {
      const supabase = getSupabaseClient();
      if (!window.confirm('Excluir esta conta/cartão e todos os lançamentos ligados a ela?')) return;
      await supabase.from('accounts').delete().eq('id', id);
      await loadAll();
    } catch (error) {
      console.error('Erro ao excluir conta:', error);
    }
  }

  // Investimentos
  async function handleAddInvestment(e: React.FormEvent) {
    e.preventDefault();
    try {
      const supabase = getSupabaseClient();
      if (!invName.trim()) return;
      await supabase.from('investments').insert({
        name: invName.trim(),
        asset_class: invClass,
        current_value: parseFloat(invValue.replace(',', '.')) || 0,
        cdi_rate: invClass === 'cofrinho' ? parseFloat(invCdi.replace(',', '.')) || 100 : 0,
        ceiling_amount: invClass === 'cofrinho' ? parseFloat(invCeiling.replace(',', '.')) || 0 : 0,
        shares: parseFloat(invShares.replace(',', '.')) || 0,
        monthly_dividend: parseFloat(invDiv.replace(',', '.')) || 0,
      });
      setInvName('');
      setInvValue('');
      setInvShares('');
      setInvDiv('');
      await loadAll();
    } catch (error) {
      console.error('Erro ao adicionar investimento:', error);
    }
  }

  async function handleUpdateInvestmentValue(inv: Investment) {
    try {
      const supabase = getSupabaseClient();
      const val = window.prompt(`Novo valor atualizado de ${inv.name}:`, String(inv.current_value));
      if (val === null) return;
      const parsed = parseFloat(val.replace(',', '.'));
      if (isNaN(parsed)) return;
      await supabase.from('investments').update({ current_value: parsed }).eq('id', inv.id);
      await loadAll();
    } catch (error) {
      console.error('Erro ao atualizar investimento:', error);
    }
  }

  async function handleDeleteInvestment(id: string) {
    try {
      const supabase = getSupabaseClient();
      if (!window.confirm('Excluir este investimento?')) return;
      await supabase.from('investments').delete().eq('id', id);
      await loadAll();
    } catch (error) {
      console.error('Erro ao excluir investimento:', error);
    }
  }

  // Metas
  async function handleAddGoal(e: React.FormEvent) {
    e.preventDefault();
    try {
      const supabase = getSupabaseClient();
      if (!goalTitle.trim()) return;
      await supabase.from('goals').insert({
        title: goalTitle.trim(),
        target_amount: parseFloat(goalTarget.replace(',', '.')) || 1000,
        current_amount: parseFloat(goalCurrent.replace(',', '.')) || 0,
      });
      setGoalTitle('');
      setGoalTarget('');
      setGoalCurrent('');
      await loadAll();
    } catch (error) {
      console.error('Erro ao adicionar meta:', error);
    }
  }

  async function handleDeleteGoal(id: string) {
    try {
      const supabase = getSupabaseClient();
      await supabase.from('goals').delete().eq('id', id);
      await loadAll();
    } catch (error) {
      console.error('Erro ao excluir meta:', error);
    }
  }

  // Categorias
  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    try {
      const supabase = getSupabaseClient();
      if (!newCat.trim()) return;
      await supabase.from('categories').insert({ name: newCat.trim() });
      setNewCat('');
      await loadAll();
    } catch (error) {
      console.error('Erro ao adicionar categoria:', error);
    }
  }

  async function handleDeleteCategory(id: string) {
    try {
      const supabase = getSupabaseClient();
      await supabase.from('categories').delete().eq('id', id);
      await loadAll();
    } catch (error) {
      console.error('Erro ao excluir categoria:', error);
    }
  }

  // Testar rota real do WhatsApp
  async function handleTestWhatsapp(e: React.FormEvent) {
    e.preventDefault();
    if (!waMsg.trim() || !waKey.trim()) {
      setWaFeedback('Preencha a chave WHATSAPP_API_KEY e a mensagem.');
      return;
    }
    sessionStorage.setItem('wa_key', waKey);
    setWaFeedback('Enviando...');
    const res = await fetch('/api/ingest/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': waKey },
      body: JSON.stringify({ text: waMsg }),
    });
    const data = await res.json();
    if (res.ok) {
      setWaFeedback(`✅ ${data.message}`);
      setWaMsg('');
      loadAll();
    } else {
      setWaFeedback(`❌ ${data.error}`);
    }
  }

  const navItems: { id: Tab; label: string; icon: any }[] = [
    { id: 'geral', label: 'Geral', icon: LayoutDashboard },
    { id: 'gastos', label: 'Gastos', icon: Receipt },
    { id: 'investimentos', label: 'Invest.', icon: TrendingUp },
    { id: 'metas', label: 'Metas', icon: Target },
    { id: 'contas', label: 'Contas', icon: Wallet },
  ];

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col md:flex-row pb-24 md:pb-0">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-60 flex-col border-r border-zinc-800/80 p-5 gap-2 sticky top-0 h-screen">
        <div className="flex items-center justify-between mb-6">
          <span className="text-lg font-bold tracking-tight">
            G.<span className="text-emerald-400">Finanças</span>
          </span>
          <button onClick={loadAll} className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-900">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                active ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}

        <button
          onClick={() => setShowTxModal(true)}
          className="mt-auto flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold py-2.5 rounded-xl text-sm transition"
        >
          <Plus className="w-4 h-4" /> Novo Gasto
        </button>
      </aside>

      {/* Conteúdo Principal */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 md:p-8 space-y-6">
        {/* Topo Mobile */}
        <div className="flex md:hidden items-center justify-between">
          <span className="text-lg font-bold tracking-tight">
            G.<span className="text-emerald-400">Finanças</span>
          </span>
          <button onClick={loadAll} className="p-2 text-zinc-400 bg-zinc-900 rounded-xl border border-zinc-800">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* ABA: VISÃO GERAL */}
        {tab === 'geral' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
                <p className="text-xs text-zinc-400">Patrimônio Real</p>
                <p className="text-xl font-bold text-white mt-1">{fmt(totalPatrimony)}</p>
              </div>
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
                <p className="text-xs text-zinc-400">Livre Agora (Débito)</p>
                <p className="text-xl font-bold text-emerald-400 mt-1">{fmt(freeDebitBalance)}</p>
              </div>
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
                <p className="text-xs text-zinc-400">Faturas ({month})</p>
                <p className="text-xl font-bold text-rose-400 mt-1">{fmt(openInvoicesTotal)}</p>
              </div>
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
                <p className="text-xs text-zinc-400">Líquido Real</p>
                <p className="text-xl font-bold text-zinc-100 mt-1">{fmt(netRealBalance)}</p>
              </div>
            </div>

            {/* Radar Financeiro Inteligente */}
            <div className="bg-gradient-to-br from-emerald-950/50 via-zinc-900 to-zinc-900 border border-emerald-500/30 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                  <Sparkles className="w-4 h-4" /> Radar Inteligente (Tempo Real)
                </div>
                <div className="flex gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                  {(['conservador', 'moderado', 'arrojado'] as RiskProfile[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => updateRiskProfile(p)}
                      className={`px-2.5 py-1 rounded-lg text-xs capitalize transition ${
                        riskProfile === p ? 'bg-emerald-500 text-zinc-950 font-semibold' : 'text-zinc-400'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="text-base font-bold text-white">{recommendation.title}</h2>
                <p className="text-sm text-zinc-300 mt-1">{recommendation.detail}</p>
              </div>

              {recommendation.actionLabel && (
                <button
                  onClick={applyRecommendation}
                  className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold px-4 py-2 rounded-xl text-sm transition"
                >
                  {recommendation.actionLabel} <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Simulador Real do Bot WhatsApp */}
            <form
              onSubmit={handleTestWhatsapp}
              className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
                <MessageSquare className="w-4 h-4 text-emerald-400" />
                Porta do Bot WhatsApp (`/api/ingest/whatsapp`)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <input
                  type="password"
                  placeholder="Sua WHATSAPP_API_KEY"
                  value={waKey}
                  onChange={(e) => setWaKey(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder='Ex: "mercado 48,50 nubank" ou "tenis 300 3x"'
                  value={waMsg}
                  onChange={(e) => setWaMsg(e.target.value)}
                  className="md:col-span-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-400">{waFeedback}</span>
                <button
                  type="submit"
                  className="bg-zinc-100 text-zinc-950 font-semibold px-4 py-1.5 rounded-xl text-xs hover:bg-white"
                >
                  Testar Envio
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ABA: GASTOS & PARCELAS */}
        {tab === 'gastos' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-lg font-bold">Gastos & Parcelas</h1>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-sm"
              />
            </div>

            {monthTransactions.length === 0 ? (
              <div className="text-center py-12 text-zinc-500 text-sm bg-zinc-900/40 rounded-2xl border border-zinc-800/60">
                Nenhum gasto registrado em {month}.
              </div>
            ) : (
              <div className="space-y-2">
                {monthTransactions.map((tx) => {
                  const acc = accounts.find((a) => a.id === tx.account_id);
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between bg-zinc-900/70 border border-zinc-800 rounded-2xl p-3.5"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm text-white">{tx.description}</span>
                          {tx.installment_total > 1 && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                              {tx.installment_current}/{tx.installment_total}
                            </span>
                          )}
                          {tx.origin === 'whatsapp' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                              WhatsApp
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400">
                          {tx.category} • {acc?.name || 'Conta removida'} • {tx.paid ? 'Pago' : 'Em aberto'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-sm text-rose-400">-{fmt(tx.amount)}</span>
                        <button
                          onClick={() => handleDeleteTx(tx)}
                          className="p-1.5 text-zinc-500 hover:text-rose-400 rounded-lg hover:bg-zinc-800"
                          title="Excluir e estornar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Gerenciar Categorias */}
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-400 uppercase">
                <Tag className="w-3.5 h-3.5" /> Categorias
              </div>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1.5 bg-zinc-950 border border-zinc-800 px-2.5 py-1 rounded-lg text-xs"
                  >
                    {c.name}
                    <button onClick={() => handleDeleteCategory(c.id)} className="text-zinc-500 hover:text-rose-400">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <form onSubmit={handleAddCategory} className="flex gap-2">
                <input
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  placeholder="Nova categoria..."
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs"
                />
                <button className="bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-xl text-xs font-medium">
                  Adicionar
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ABA: INVESTIMENTOS */}
        {tab === 'investimentos' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
                <p className="text-xs text-zinc-400">Total Investido</p>
                <p className="text-xl font-bold text-emerald-400 mt-1">{fmt(totalInvested)}</p>
              </div>
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
                <p className="text-xs text-zinc-400">Dividendos Est./Mês</p>
                <p className="text-xl font-bold text-white mt-1">{fmt(estimatedMonthlyDividends)}</p>
              </div>
            </div>

            <div className="space-y-2.5">
              {investments.map((inv) => {
                const pct =
                  inv.asset_class === 'cofrinho' && Number(inv.ceiling_amount) > 0
                    ? Math.min(100, (Number(inv.current_value) / Number(inv.ceiling_amount)) * 100)
                    : null;
                return (
                  <div key={inv.id} className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-sm text-white">{inv.name}</span>
                        <span className="ml-2 text-[10px] uppercase px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                          {inv.asset_class}
                        </span>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          {inv.asset_class === 'cofrinho'
                            ? `${inv.cdi_rate}% CDI ${Number(inv.ceiling_amount) > 0 ? `• Teto ${fmt(inv.ceiling_amount)}` : ''}`
                            : `${inv.shares} cotas • Div. ${fmt(inv.monthly_dividend)}/cota`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleUpdateInvestmentValue(inv)}
                          className="font-bold text-sm text-emerald-400 hover:underline"
                          title="Toque para atualizar valor"
                        >
                          {fmt(inv.current_value)}
                        </button>
                        <button
                          onClick={() => handleDeleteInvestment(inv.id)}
                          className="p-1.5 text-zinc-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {pct !== null && (
                      <div className="w-full bg-zinc-950 rounded-full h-1.5 overflow-hidden">
                        <div className="bg-emerald-500 h-full" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddInvestment} className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <p className="text-sm font-semibold">Adicionar Investimento</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Nome (ex: Meli+ ou MXRF11)"
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                />
                <select
                  value={invClass}
                  onChange={(e) => setInvClass(e.target.value as any)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                >
                  <option value="cofrinho">Cofrinho / Renda Fixa</option>
                  <option value="fii">FII</option>
                  <option value="acao">Ação</option>
                  <option value="tesouro">Tesouro IPCA+/Selic</option>
                </select>
                <input
                  placeholder="Valor atual (R$)"
                  value={invValue}
                  onChange={(e) => setInvValue(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                />
                {invClass === 'cofrinho' ? (
                  <>
                    <input
                      placeholder="% do CDI (ex: 120)"
                      value={invCdi}
                      onChange={(e) => setInvCdi(e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Teto (R$, 0 se livre)"
                      value={invCeiling}
                      onChange={(e) => setInvCeiling(e.target.value)}
                      className="col-span-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                    />
                  </>
                ) : (
                  <>
                    <input
                      placeholder="Qtd cotas"
                      value={invShares}
                      onChange={(e) => setInvShares(e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Dividendo/cota (ex: 0.10)"
                      value={invDiv}
                      onChange={(e) => setInvDiv(e.target.value)}
                      className="col-span-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                    />
                  </>
                )}
              </div>
              <button className="w-full bg-emerald-500 text-zinc-950 font-semibold py-2 rounded-xl text-sm">
                Salvar Investimento
              </button>
            </form>
          </div>
        )}

        {/* ABA: METAS */}
        {tab === 'metas' && (
          <div className="space-y-5">
            <h1 className="text-lg font-bold">Metas</h1>
            <div className="space-y-3">
              {goals.map((g) => {
                const current = Number(g.current_amount) || totalPatrimony;
                const pct = Math.min(100, (current / Number(g.target_amount)) * 100);
                return (
                  <div key={g.id} className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-sm">{g.title}</p>
                        <p className="text-xs text-zinc-400">
                          {fmt(current)} de {fmt(g.target_amount)} ({pct.toFixed(1)}%)
                        </p>
                      </div>
                      <button onClick={() => handleDeleteGoal(g.id)} className="text-zinc-500 hover:text-rose-400">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="w-full bg-zinc-950 rounded-full h-2 overflow-hidden">
                      <div className="bg-emerald-500 h-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddGoal} className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <p className="text-sm font-semibold">Nova Meta</p>
              <input
                placeholder="Nome da meta (ex: Primeiros R$ 100 mil)"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Alvo (R$)"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                />
                <input
                  placeholder="Atual (0 = usa patrimônio)"
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <button className="w-full bg-emerald-500 text-zinc-950 font-semibold py-2 rounded-xl text-sm">
                Criar Meta
              </button>
            </form>
          </div>
        )}

        {/* ABA: CONTAS & CARTÕES */}
        {tab === 'contas' && (
          <div className="space-y-5">
            <h1 className="text-lg font-bold">Contas & Cartões</h1>

            <div className="space-y-2.5">
              {accounts.map((acc) => {
                const invoice = transactions
                  .filter((t) => t.account_id === acc.id && t.billing_month === month && !t.paid)
                  .reduce((s, t) => s + Number(t.amount), 0);

                return (
                  <div key={acc.id} className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        {acc.type === 'cartao' ? (
                          <CreditCard className="w-4 h-4 text-purple-400" />
                        ) : (
                          <Wallet className="w-4 h-4 text-emerald-400" />
                        )}
                        <span className="font-semibold text-sm">{acc.name}</span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {acc.type === 'cartao'
                          ? `Fecha dia ${acc.closing_day} • Vence dia ${acc.due_day} • Fatura (${month}): ${fmt(invoice)}`
                          : 'Conta Corrente / Débito'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {acc.type === 'conta' ? (
                        <button
                          onClick={() => handleUpdateBalance(acc)}
                          className="font-bold text-sm text-emerald-400 hover:underline"
                          title="Toque para ajustar o saldo real"
                        >
                          {fmt(acc.balance)}
                        </button>
                      ) : (
                        invoice > 0 && (
                          <button
                            onClick={() => handlePayInvoice(acc.id, invoice)}
                            className="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-lg text-xs font-medium"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Pagar
                          </button>
                        )
                      )}
                      <button
                        onClick={() => handleDeleteAccount(acc.id)}
                        className="p-1.5 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddAccount} className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <p className="text-sm font-semibold">Nova Conta ou Cartão</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Nome (ex: Nubank)"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                />
                <select
                  value={accType}
                  onChange={(e) => setAccType(e.target.value as any)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                >
                  <option value="conta">Conta Corrente (Débito)</option>
                  <option value="cartao">Cartão de Crédito</option>
                </select>
                {accType === 'conta' ? (
                  <input
                    placeholder="Saldo atual (R$)"
                    value={accBalance}
                    onChange={(e) => setAccBalance(e.target.value)}
                    className="col-span-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                  />
                ) : (
                  <>
                    <input
                      placeholder="Limite (R$)"
                      value={accLimit}
                      onChange={(e) => setAccLimit(e.target.value)}
                      className="col-span-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Dia fechamento (ex: 2)"
                      value={accClose}
                      onChange={(e) => setAccClose(e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Dia vencimento (ex: 11)"
                      value={accDue}
                      onChange={(e) => setAccDue(e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                    />
                  </>
                )}
              </div>
              <button className="w-full bg-emerald-500 text-zinc-950 font-semibold py-2 rounded-xl text-sm">
                Salvar
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Bottom Nav Mobile */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-zinc-950/95 backdrop-blur border-t border-zinc-800 px-2 py-2 flex items-center justify-around z-40">
        {navItems.slice(0, 2).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-1 text-[10px] ${tab === item.id ? 'text-emerald-400' : 'text-zinc-500'}`}
            >
              <Icon className="w-5 h-5" />
              {item.label}
            </button>
          );
        })}

        <button
          onClick={() => setShowTxModal(true)}
          className="-mt-6 w-12 h-12 rounded-full bg-emerald-500 text-zinc-950 flex items-center justify-center shadow-lg shadow-emerald-500/25"
        >
          <Plus className="w-6 h-6" />
        </button>

        {navItems.slice(2).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-1 text-[10px] ${tab === item.id ? 'text-emerald-400' : 'text-zinc-500'}`}
            >
              <Icon className="w-5 h-5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Modal de Novo Gasto */}
      {showTxModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-end md:items-center justify-center p-4 z-50">
          <form
            onSubmit={handleAddTx}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base">Registrar Gasto</h2>
              <button type="button" onClick={() => setShowTxModal(false)} className="text-zinc-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            {accounts.length === 0 ? (
              <p className="text-xs text-amber-400">
                Cadastre pelo menos uma conta ou cartão na aba Contas antes de lançar gastos.
              </p>
            ) : (
              <>
                <input
                  required
                  placeholder="Descrição (ex: Mercado)"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Valor total (R$)"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                  />
                  <select
                    value={txAccount}
                    onChange={(e) => setTxAccount(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.type === 'cartao' ? 'Crédito' : 'Débito'})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={txCat}
                    onChange={(e) => setTxCat(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={48}
                    placeholder="Parcelas (ex: 1)"
                    value={txInst}
                    onChange={(e) => setTxInst(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm"
                  />
                </div>
                <button className="w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">
                  Salvar Gasto
                </button>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}