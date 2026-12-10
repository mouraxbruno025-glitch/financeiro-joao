
'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'

type Despesa = {
  id: string
  expense_date: string
  expense_type: string
  description: string
  amount: number
  notes: string | null
}

export default function DespesasPage() {
  const supabase = createClient()

  const [despesas, setDespesas] = useState<Despesa[]>([])
  const [saldoPessoal, setSaldoPessoal] = useState(0)
  const [saldoCofre, setSaldoCofre] = useState(0)

  const [tipo, setTipo] = useState('personal')
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [data, setData] = useState('')
  const [observacoes, setObservacoes] = useState('')

  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [excluindoId, setExcluindoId] = useState<string | null>(null)

  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState(false)

  async function carregarDados() {
    setCarregando(true)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setMensagem('Usuário não autenticado.')
      setErro(true)
      setCarregando(false)
      return
    }

    const [distribuicoes, saidas] = await Promise.all([
      supabase
        .from('profit_distributions')
        .select('personal_amount, vault_amount'),

      supabase
        .from('expenses')
        .select('*')
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false }),
    ])

    if (distribuicoes.error || saidas.error) {
      setMensagem('Erro ao carregar os dados financeiros.')
      setErro(true)
      setCarregando(false)
      return
    }

    const totalPessoal = (distribuicoes.data || []).reduce(
      (total, item) => total + Number(item.personal_amount || 0),
      0
    )

    const totalCofre = (distribuicoes.data || []).reduce(
      (total, item) => total + Number(item.vault_amount || 0),
      0
    )

    const lista = (saidas.data || []) as Despesa[]

    const gastosPessoais = lista
      .filter((item) => item.expense_type === 'personal')
      .reduce((total, item) => total + Number(item.amount || 0), 0)

    const retiradasCofre = lista
      .filter((item) => item.expense_type === 'vault_withdrawal')
      .reduce((total, item) => total + Number(item.amount || 0), 0)

    setSaldoPessoal(totalPessoal - gastosPessoais)
    setSaldoCofre(totalCofre - retiradasCofre)
    setDespesas(lista)
    setCarregando(false)
  }

  useEffect(() => {
    const hoje = new Date()
    const ano = hoje.getFullYear()
    const mes = String(hoje.getMonth() + 1).padStart(2, '0')
    const dia = String(hoje.getDate()).padStart(2, '0')

    setData(`${ano}-${mes}-${dia}`)
    carregarDados()
  }, [])

  function moeda(valor: number) {
    return valor.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    })
  }

  function limparFormulario() {
    setEditandoId(null)
    setTipo('personal')
    setDescricao('')
    setValor('')
    setObservacoes('')
    setMensagem('')
    setErro(false)
  }

  function iniciarEdicao(item: Despesa) {
    setEditandoId(item.id)
    setTipo(item.expense_type)
    setDescricao(item.description)
    setValor(String(item.amount))
    setData(item.expense_date)
    setObservacoes(item.notes || '')
    setMensagem('')
    setErro(false)

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  async function salvarDespesa(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMensagem('')
    setErro(false)

    const valorNumerico = Number(valor.replace(',', '.'))

    if (!descricao.trim()) {
      setMensagem('Informe a descrição da despesa.')
      setErro(true)
      return
    }

    if (!data) {
      setMensagem('Informe a data da despesa.')
      setErro(true)
      return
    }

    if (!Number.isFinite(valorNumerico) || valorNumerico <= 0) {
      setMensagem('Informe um valor válido.')
      setErro(true)
      return
    }

    setSalvando(true)

    // Verifica se a data escolhida pertence a um mês fechado.
    const {
      data: mesFechado,
      error: erroFechamento,
    } = await supabase.rpc('is_month_closed', {
      p_date: data,
    })

    if (erroFechamento) {
      setMensagem('Não foi possível verificar se o mês está fechado.')
      setErro(true)
      setSalvando(false)
      return
    }

    if (mesFechado) {
      setMensagem(
        'Este mês está fechado. Reabra o mês para registrar ou alterar despesas.'
      )
      setErro(true)
      setSalvando(false)
      return
    }

    const despesaOriginal = despesas.find(
      (item) => item.id === editandoId
    )

    // Na edição, também verifica o mês original da despesa.
    if (despesaOriginal) {
      const { data: mesOriginalFechado, error: erroMesOriginal } =
        await supabase.rpc('is_month_closed', {
          p_date: despesaOriginal.expense_date,
        })

      if (erroMesOriginal) {
        setMensagem('Não foi possível verificar o mês original da despesa.')
        setErro(true)
        setSalvando(false)
        return
      }

      if (mesOriginalFechado) {
        setMensagem(
          'O mês original desta despesa está fechado. Reabra o mês para alterá-la.'
        )
        setErro(true)
        setSalvando(false)
        return
      }
    }

    // Recupera o saldo da própria despesa durante uma edição.
    let saldoDisponivel =
      tipo === 'personal' ? saldoPessoal : saldoCofre

    if (
      despesaOriginal &&
      despesaOriginal.expense_type === tipo
    ) {
      saldoDisponivel += Number(despesaOriginal.amount)
    }

    if (valorNumerico > saldoDisponivel) {
      setMensagem(
        `Saldo insuficiente. Disponível para esta alteração: ${moeda(saldoDisponivel)}.`
      )
      setErro(true)
      setSalvando(false)
      return
    }

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setMensagem('Usuário não autenticado.')
      setErro(true)
      setSalvando(false)
      return
    }

    let resultado

    if (editandoId) {
      resultado = await supabase
        .from('expenses')
        .update({
          expense_date: data,
          expense_type: tipo,
          description: descricao.trim(),
          amount: valorNumerico,
          notes: observacoes.trim() || null,
        })
        .eq('id', editandoId)
        .eq('user_id', user.id)
    } else {
      resultado = await supabase
        .from('expenses')
        .insert({
          user_id: user.id,
          expense_date: data,
          expense_type: tipo,
          description: descricao.trim(),
          amount: valorNumerico,
          notes: observacoes.trim() || null,
        })
    }

    if (resultado.error) {
      if (resultado.error.message.includes('Este mês está fechado')) {
        setMensagem(
          'Este mês está fechado. Reabra o mês para alterar ou registrar despesas.'
        )
      } else {
        setMensagem(
          editandoId
            ? 'Não foi possível atualizar a despesa.'
            : 'Não foi possível salvar a despesa.'
        )
      }

      setErro(true)
      setSalvando(false)
      return
    }

    setMensagem(
      editandoId
        ? 'Despesa atualizada com sucesso!'
        : 'Despesa cadastrada com sucesso!'
    )
    setErro(false)

    setEditandoId(null)
    setDescricao('')
    setValor('')
    setObservacoes('')

    await carregarDados()
    setSalvando(false)
  }

  async function excluirDespesa(item: Despesa) {
    const confirmado = window.confirm(
      `Deseja realmente excluir a despesa "${item.description}" no valor de ${moeda(Number(item.amount))}?`
    )

    if (!confirmado) return

    setExcluindoId(item.id)
    setMensagem('')
    setErro(false)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setMensagem('Usuário não autenticado.')
      setErro(true)
      setExcluindoId(null)
      return
    }

    // Verifica se o mês da despesa está fechado.
    const {
      data: mesFechado,
      error: erroFechamento,
    } = await supabase.rpc('is_month_closed', {
      p_date: item.expense_date,
    })

    if (erroFechamento) {
      setMensagem('Não foi possível verificar se o mês está fechado.')
      setErro(true)
      setExcluindoId(null)
      return
    }

    if (mesFechado) {
      setMensagem(
        'Este mês está fechado. Reabra o mês para excluir esta despesa.'
      )
      setErro(true)
      setExcluindoId(null)
      return
    }

    const { error: erroExclusao } = await supabase
      .from('expenses')
      .delete()
      .eq('id', item.id)
      .eq('user_id', user.id)

    if (erroExclusao) {
      if (erroExclusao.message.includes('Este mês está fechado')) {
        setMensagem(
          'Este mês está fechado. Reabra o mês para excluir esta despesa.'
        )
      } else {
        setMensagem('Não foi possível excluir a despesa.')
      }

      setErro(true)
      setExcluindoId(null)
      return
    }

    if (editandoId === item.id) {
      limparFormulario()
    }

    setMensagem('Despesa excluída com sucesso!')
    setErro(false)

    await carregarDados()
    setExcluindoId(null)
  }

  const totalPessoalGasto = despesas
    .filter((item) => item.expense_type === 'personal')
    .reduce((total, item) => total + Number(item.amount), 0)

  const totalCofreRetirado = despesas
    .filter((item) => item.expense_type === 'vault_withdrawal')
    .reduce((total, item) => total + Number(item.amount), 0)

  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-8">
      <div className="mx-auto max-w-6xl">

        <header className="mb-8">
          <Link
            href="/dashboard"
            className="text-sm font-semibold text-emerald-700 hover:underline"
          >
            ← Voltar ao painel
          </Link>

          <h1 className="mt-4 text-3xl font-bold text-slate-900">
            Despesas e retiradas
          </h1>

          <p className="mt-2 text-slate-500">
            Controle seus gastos pessoais e as retiradas do cofre.
          </p>
        </header>

        <section className="mb-8 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Saldo pessoal disponível
            </p>

            <p className="mt-3 text-3xl font-bold text-purple-700">
              {moeda(saldoPessoal)}
            </p>

            <p className="mt-2 text-sm text-slate-400">
              Total gasto: {moeda(totalPessoalGasto)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Cofre disponível
            </p>

            <p className="mt-3 text-3xl font-bold text-amber-700">
              {moeda(saldoCofre)}
            </p>

            <p className="mt-2 text-sm text-slate-400">
              Total retirado: {moeda(totalCofreRetirado)}
            </p>
          </div>
        </section>

        <section className="mb-8 rounded-2xl bg-white p-6 shadow-sm md:p-8">
          <h2 className="mb-6 text-xl font-bold text-slate-800">
            {editandoId ? 'Editar despesa' : 'Registrar nova saída'}
          </h2>

          <form onSubmit={salvarDespesa} className="space-y-5">

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Tipo de saída
              </label>

              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-800 outline-none focus:border-emerald-500"
              >
                <option value="personal">Gasto pessoal (20%)</option>
                <option value="vault_withdrawal">Retirada do cofre (15%)</option>
              </select>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Descrição
                </label>

                <input
                  type="text"
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Ex.: mercado, combustível..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-slate-800 outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Valor (R$)
                </label>

                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-xl border border-slate-300 p-3 text-slate-800 outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Data
              </label>

              <input
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-slate-800 outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Observações (opcional)
              </label>

              <textarea
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Alguma informação adicional..."
                rows={3}
                className="w-full rounded-xl border border-slate-300 p-3 text-slate-800 outline-none focus:border-emerald-500"
              />
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-sm text-slate-500">
                Saldo disponível para esta saída:
              </p>

              <p className="mt-1 text-xl font-bold text-slate-800">
                {moeda(tipo === 'personal' ? saldoPessoal : saldoCofre)}
              </p>
            </div>

            {mensagem && (
              <div className={`rounded-xl p-4 text-sm ${
                erro
                  ? 'bg-red-50 text-red-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}>
                {mensagem}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={salvando || carregando}
                className="rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {salvando
                  ? 'Salvando...'
                  : editandoId
                    ? 'Salvar alterações'
                    : 'Cadastrar saída'}
              </button>

              {editandoId && (
                <button
                  type="button"
                  onClick={limparFormulario}
                  disabled={salvando}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancelar edição
                </button>
              )}
            </div>

          </form>
        </section>

        <section className="rounded-2xl bg-white p-6 shadow-sm md:p-8">
          <h2 className="mb-6 text-xl font-bold text-slate-800">
            Histórico de saídas
          </h2>

          {carregando ? (
            <p className="text-slate-500">Carregando despesas...</p>
          ) : despesas.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-5 text-center text-slate-500">
              Nenhuma despesa cadastrada ainda.
            </p>
          ) : (
            <div className="space-y-3">
              {despesas.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">
                      {item.description}
                    </p>

                    <p className="mt-1 text-sm text-slate-600">
                      {new Date(`${item.expense_date}T12:00:00`).toLocaleDateString('pt-BR')}
                      {' · '}
                      {item.expense_type === 'personal'
                        ? 'Gasto pessoal'
                        : 'Retirada do cofre'}
                    </p>

                    {item.notes && (
                      <p className="mt-1 text-sm text-slate-500">
                        {item.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                    <p className={`text-lg font-bold ${
                      item.expense_type === 'personal'
                        ? 'text-purple-700'
                        : 'text-amber-700'
                    }`}>
                      - {moeda(Number(item.amount))}
                    </p>

                    <button
                      type="button"
                      onClick={() => iniciarEdicao(item)}
                      disabled={!!excluindoId || salvando}
                      className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                    >
                      Editar
                    </button>

                    <button
                      type="button"
                      onClick={() => excluirDespesa(item)}
                      disabled={excluindoId === item.id || !!excluindoId || salvando}
                      className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      {excluindoId === item.id ? 'Excluindo...' : 'Excluir'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

      </div>
    </main>
  )
}
