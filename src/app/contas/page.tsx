
'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'

type Conta = {
  id: string
  bill_name: string
  due_date: string
  expected_amount: number
  paid_amount: number
  notes: string | null
}

type Pagamento = {
  id: string
  fixed_bill_id: string
  amount: number
  paid_at: string
}

function moeda(valor: number) {
  return Number(valor).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}

function dataLocal() {
  const hoje = new Date()
  const ano = hoje.getFullYear()
  const mes = String(hoje.getMonth() + 1).padStart(2, '0')
  const dia = String(hoje.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 placeholder:text-slate-500 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100'

export default function ContasPage() {
  const supabase = createClient()

  const [contas, setContas] = useState<Conta[]>([])
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([])
  const [reserva, setReserva] = useState(0)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')

  const [nome, setNome] = useState('')
  const [vencimento, setVencimento] = useState(dataLocal())
  const [valor, setValor] = useState('')
  const [observacoes, setObservacoes] = useState('')

  const [contaSelecionada, setContaSelecionada] = useState('')
  const [valorPagamento, setValorPagamento] = useState('')

  const [editandoId, setEditandoId] = useState('')
  const [editNome, setEditNome] = useState('')
  const [editVencimento, setEditVencimento] = useState('')
  const [editValor, setEditValor] = useState('')
  const [editObservacoes, setEditObservacoes] = useState('')

  async function carregarDados() {
    setCarregando(true)
    setErro('')

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setErro('Usuário não autenticado.')
      setCarregando(false)
      return
    }

    const [contasResult, distribuicoesResult, pagamentosResult] =
      await Promise.all([
        supabase
          .from('fixed_bills')
          .select('*')
          .order('due_date', { ascending: true }),

        supabase
          .from('profit_distributions')
          .select('bills_amount'),

        supabase
          .from('fixed_bill_payments')
          .select('*')
          .order('paid_at', { ascending: false })
          .limit(1000),
      ])

    if (
      contasResult.error ||
      distribuicoesResult.error ||
      pagamentosResult.error
    ) {
      setErro('Não foi possível carregar os dados.')
      setCarregando(false)
      return
    }

    setContas(contasResult.data || [])
    setPagamentos(pagamentosResult.data || [])

    const totalReservado = (distribuicoesResult.data || []).reduce(
      (total, item) => total + Number(item.bills_amount || 0),
      0
    )

    setReserva(totalReservado)
    setCarregando(false)
  }

  useEffect(() => {
    carregarDados()
  }, [])

  const hoje = dataLocal()

  const dataLimite = new Date()
  dataLimite.setDate(dataLimite.getDate() + 7)

  const limite = `${dataLimite.getFullYear()}-${String(
    dataLimite.getMonth() + 1
  ).padStart(2, '0')}-${String(dataLimite.getDate()).padStart(2, '0')}`

  function calcularPendente(conta: Conta) {
    return Math.max(
      0,
      Number(conta.expected_amount) - Number(conta.paid_amount)
    )
  }

  function statusConta(conta: Conta) {
    const pendente = calcularPendente(conta)
    const pago = Number(conta.paid_amount)

    if (pendente === 0) return 'Paga'
    if (conta.due_date < hoje) return 'Vencida'
    if (pago > 0) return 'Parcialmente paga'

    return 'Pendente'
  }

  const totalPrevisto = contas.reduce(
    (total, conta) => total + Number(conta.expected_amount || 0),
    0
  )

  const totalPago = contas.reduce(
    (total, conta) => total + Number(conta.paid_amount || 0),
    0
  )

  const totalPendente = contas.reduce(
    (total, conta) => total + calcularPendente(conta),
    0
  )

  const totalVencido = contas.reduce(
    (total, conta) =>
      total +
      (statusConta(conta) === 'Vencida' ? calcularPendente(conta) : 0),
    0
  )

  const contasProximas = contas.filter(
    (conta) =>
      calcularPendente(conta) > 0 &&
      conta.due_date >= hoje &&
      conta.due_date <= limite
  )

  const totalProximoVencimento = contasProximas.reduce(
    (total, conta) => total + calcularPendente(conta),
    0
  )

  const saldoDisponivel = reserva - totalPago

  const totalPagoMes = pagamentos.reduce((total, pagamento) => {
    const dataPagamento = new Date(pagamento.paid_at)

    const anoMes = `${dataPagamento.getFullYear()}-${String(
      dataPagamento.getMonth() + 1
    ).padStart(2, '0')}`

    return anoMes === hoje.substring(0, 7)
      ? total + Number(pagamento.amount)
      : total
  }, 0)

  async function cadastrarConta(e: React.FormEvent) {
    e.preventDefault()
    setMensagem('')
    setErro('')

    const valorNumerico = Number(valor.replace(',', '.'))

    if (!nome.trim() || !vencimento || valorNumerico <= 0) {
      setErro('Preencha o nome, vencimento e valor corretamente.')
      return
    }

    setSalvando(true)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setErro('Usuário não autenticado.')
      setSalvando(false)
      return
    }

    const { error } = await supabase
      .from('fixed_bills')
      .insert({
        user_id: user.id,
        bill_name: nome.trim(),
        due_date: vencimento,
        expected_amount: valorNumerico,
        paid_amount: 0,
        notes: observacoes.trim() || null,
      })

    if (error) {
      setErro('Erro ao cadastrar conta: ' + error.message)
    } else {
      setMensagem('Conta cadastrada com sucesso!')
      setNome('')
      setValor('')
      setObservacoes('')
      await carregarDados()
    }

    setSalvando(false)
  }

  async function registrarPagamento(e: React.FormEvent) {
    e.preventDefault()
    setMensagem('')
    setErro('')

    const conta = contas.find((item) => item.id === contaSelecionada)
    const pagamento = Number(valorPagamento.replace(',', '.'))

    if (!conta || pagamento <= 0) {
      setErro('Informe um valor de pagamento válido.')
      return
    }

    const pendente = calcularPendente(conta)

    if (pagamento > pendente) {
      setErro(`O pagamento não pode ultrapassar ${moeda(pendente)}.`)
      return
    }

    if (pagamento > saldoDisponivel) {
      setErro(
        `Saldo insuficiente na reserva. Disponível: ${moeda(
          Math.max(0, saldoDisponivel)
        )}.`
      )
      return
    }

    setSalvando(true)

    const { error } = await supabase.rpc(
      'register_fixed_bill_payment',
      {
        p_bill_id: conta.id,
        p_amount: pagamento,
      }
    )

    if (error) {
      setErro('Erro ao registrar pagamento: ' + error.message)
    } else {
      setMensagem('Pagamento registrado e salvo no histórico!')
      setContaSelecionada('')
      setValorPagamento('')
      await carregarDados()
    }

    setSalvando(false)
  }

  function iniciarEdicao(conta: Conta) {
    setMensagem('')
    setErro('')
    setEditandoId(conta.id)
    setEditNome(conta.bill_name)
    setEditVencimento(conta.due_date)
    setEditValor(String(conta.expected_amount))
    setEditObservacoes(conta.notes || '')
  }

  function cancelarEdicao() {
    setEditandoId('')
    setEditNome('')
    setEditVencimento('')
    setEditValor('')
    setEditObservacoes('')
  }

  async function salvarEdicao(e: React.FormEvent) {
    e.preventDefault()
    setMensagem('')
    setErro('')

    const conta = contas.find((item) => item.id === editandoId)
    const novoValor = Number(editValor.replace(',', '.'))

    if (!conta) {
      setErro('Conta não encontrada.')
      return
    }

    if (!editNome.trim() || !editVencimento || novoValor <= 0) {
      setErro('Preencha os dados da conta corretamente.')
      return
    }

    if (novoValor < Number(conta.paid_amount)) {
      setErro(
        `O novo valor não pode ser menor que o total já pago (${moeda(
          Number(conta.paid_amount)
        )}).`
      )
      return
    }

    setSalvando(true)

    const { error } = await supabase
      .from('fixed_bills')
      .update({
        bill_name: editNome.trim(),
        due_date: editVencimento,
        expected_amount: novoValor,
        notes: editObservacoes.trim() || null,
      })
      .eq('id', conta.id)

    if (error) {
      setErro('Erro ao atualizar conta: ' + error.message)
    } else {
      setMensagem('Conta atualizada com sucesso!')
      cancelarEdicao()
      await carregarDados()
    }

    setSalvando(false)
  }

  async function excluirConta(conta: Conta) {
    setMensagem('')
    setErro('')

    const possuiPagamento =
      Number(conta.paid_amount) > 0 ||
      pagamentos.some((pagamento) => pagamento.fixed_bill_id === conta.id)

    if (possuiPagamento) {
      setErro(
        'Esta conta possui pagamentos registrados e não pode ser excluída para proteger o histórico financeiro.'
      )
      return
    }

    const confirmar = window.confirm(
      `Tem certeza que deseja excluir a conta "${conta.bill_name}"? Essa ação não poderá ser desfeita.`
    )

    if (!confirmar) return

    setSalvando(true)

    const { error } = await supabase
      .from('fixed_bills')
      .delete()
      .eq('id', conta.id)

    if (error) {
      setErro('Erro ao excluir conta: ' + error.message)
    } else {
      setMensagem('Conta excluída com sucesso!')
      await carregarDados()
    }

    setSalvando(false)
  }

  const coresStatus: Record<string, string> = {
    Paga: 'bg-emerald-100 text-emerald-900 border border-emerald-300',
    'Parcialmente paga': 'bg-blue-100 text-blue-900 border border-blue-300',
    Pendente: 'bg-orange-100 text-orange-900 border border-orange-300',
    Vencida: 'bg-red-100 text-red-900 border border-red-300',
  }

  return (
    <main className="min-h-screen bg-slate-100 p-5 text-slate-900 md:p-8">
      <div className="mx-auto max-w-7xl">

        <header className="mb-8">
          <p className="text-sm font-bold text-emerald-800">
            FINANCEIRO - JOÃO
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-950">
            Contas fixas
          </h1>

          <p className="mt-2 text-slate-700">
            Controle suas contas, vencimentos e pagamentos.
          </p>

          <a
            href="/dashboard"
            className="mt-4 inline-block text-sm font-bold text-emerald-800 hover:underline"
          >
            ← Voltar ao Dashboard
          </a>
        </header>

        {mensagem && (
          <div className="mb-5 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
            {mensagem}
          </div>
        )}

        {erro && (
          <div className="mb-5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-900">
            {erro}
          </div>
        )}

        {totalVencido > 0 && (
          <div className="mb-5 rounded-xl border border-red-300 bg-red-50 p-5">
            <h2 className="font-bold text-red-950">
              Atenção: existem contas vencidas!
            </h2>
            <p className="mt-1 text-sm text-red-900">
              Você possui {moeda(totalVencido)} em contas atrasadas.
            </p>
          </div>
        )}

        {contasProximas.length > 0 && (
          <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-5">
            <h2 className="font-bold text-amber-950">
              Contas próximas do vencimento
            </h2>
            <p className="mt-1 text-sm text-amber-900">
              {contasProximas.length} conta(s) vencem nos próximos 7 dias,
              totalizando {moeda(totalProximoVencimento)}.
            </p>
          </div>
        )}

        <section className="mb-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { titulo: 'Reserva acumulada', valor: reserva, cor: 'text-emerald-800' },
            { titulo: 'Total previsto', valor: totalPrevisto, cor: 'text-slate-950' },
            { titulo: 'Total pago', valor: totalPago, cor: 'text-blue-800' },
            { titulo: 'Total pendente', valor: totalPendente, cor: 'text-orange-800' },
            { titulo: 'Contas vencidas', valor: totalVencido, cor: 'text-red-800' },
            { titulo: 'Próximos vencimentos', valor: totalProximoVencimento, cor: 'text-amber-800' },
          ].map((item) => (
            <div key={item.titulo} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-sm font-semibold text-slate-700">{item.titulo}</p>
              <p className={`mt-3 text-2xl font-bold ${item.cor}`}>
                {moeda(item.valor)}
              </p>
            </div>
          ))}
        </section>

        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-950">
            Saldo disponível para contas
          </h2>
          <p className="mt-3 text-3xl font-bold text-emerald-800">
            {moeda(Math.max(0, saldoDisponivel))}
          </p>
          <p className="mt-2 text-sm text-slate-700">
            Reserva acumulada menos os pagamentos já realizados.
          </p>
        </section>

        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-2 text-xl font-bold text-slate-950">
            Pagamentos deste mês
          </h2>
          <p className="text-3xl font-bold text-blue-800">
            {moeda(totalPagoMes)}
          </p>
          <p className="mt-2 text-sm text-slate-700">
            Soma dos pagamentos registrados neste mês.
          </p>
        </section>

        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-bold text-slate-950">
            Cadastrar nova conta
          </h2>

          <form onSubmit={cadastrarConta} className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-800">
                Nome da conta
              </label>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Internet, Luz, Água..."
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-800">
                Data de vencimento
              </label>
              <input
                type="date"
                value={vencimento}
                onChange={(e) => setVencimento(e.target.value)}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-800">
                Valor previsto (R$)
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                placeholder="Ex: 150,00"
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-800">
                Observações
              </label>
              <input
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Opcional"
                className={inputClass}
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={salvando}
                className="rounded-xl bg-emerald-700 px-6 py-3 font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {salvando ? 'Salvando...' : 'Cadastrar conta'}
              </button>
            </div>
          </form>
        </section>

        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-bold text-slate-950">
            Registrar pagamento
          </h2>

          <form onSubmit={registrarPagamento} className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-800">
                Selecione a conta
              </label>
              <select
                value={contaSelecionada}
                onChange={(e) => setContaSelecionada(e.target.value)}
                className={inputClass}
                required
              >
                <option value="">Escolha uma conta</option>
                {contas
                  .filter((conta) => calcularPendente(conta) > 0)
                  .map((conta) => (
                    <option key={conta.id} value={conta.id}>
                      {conta.bill_name} - Falta {moeda(calcularPendente(conta))}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-800">
                Valor do pagamento (R$)
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={valorPagamento}
                onChange={(e) => setValorPagamento(e.target.value)}
                placeholder="Ex: 100,00"
                className={inputClass}
                required
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={salvando || !contaSelecionada}
                className="rounded-xl bg-blue-700 px-6 py-3 font-bold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {salvando ? 'Salvando...' : 'Registrar pagamento'}
              </button>
            </div>
          </form>
        </section>

        <section className="mb-8 rounded-2xl border border-slate-300 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-bold text-slate-950">
            Contas cadastradas
          </h2>

          {carregando ? (
            <p className="font-medium text-slate-700">Carregando contas...</p>
          ) : contas.length === 0 ? (
            <p className="font-medium text-slate-700">Nenhuma conta cadastrada ainda.</p>
          ) : (
            <div className="space-y-4">
              {contas.map((conta) => {
                const pendente = calcularPendente(conta)
                const pago = Number(conta.paid_amount)
                const status = statusConta(conta)

                const percentual = Number(conta.expected_amount) > 0
                  ? (pago / Number(conta.expected_amount)) * 100
                  : 0

                const proximaDoVencimento =
                  pendente > 0 &&
                  conta.due_date >= hoje &&
                  conta.due_date <= limite

                const possuiPagamento =
                  pago > 0 ||
                  pagamentos.some((p) => p.fixed_bill_id === conta.id)

                if (editandoId === conta.id) {
                  return (
                    <form
                      key={conta.id}
                      onSubmit={salvarEdicao}
                      className="rounded-xl border-2 border-blue-300 bg-blue-50 p-5"
                    >
                      <h3 className="mb-4 font-bold text-slate-950">
                        Editando: {conta.bill_name}
                      </h3>

                      <div className="grid gap-4 md:grid-cols-2">
                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800">
                            Nome da conta
                          </label>
                          <input
                            value={editNome}
                            onChange={(e) => setEditNome(e.target.value)}
                            className={inputClass}
                            required
                          />
                        </div>

                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800">
                            Vencimento
                          </label>
                          <input
                            type="date"
                            value={editVencimento}
                            onChange={(e) => setEditVencimento(e.target.value)}
                            className={inputClass}
                            required
                          />
                        </div>

                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800">
                            Valor previsto
                          </label>
                          <input
                            type="number"
                            min={Math.max(0.01, Number(conta.paid_amount))}
                            step="0.01"
                            value={editValor}
                            onChange={(e) => setEditValor(e.target.value)}
                            className={inputClass}
                            required
                          />
                          <p className="mt-1 text-xs font-medium text-slate-700">
                            Já pago: {moeda(pago)}
                          </p>
                        </div>

                        <div>
                          <label className="mb-2 block text-sm font-semibold text-slate-800">
                            Observações
                          </label>
                          <input
                            value={editObservacoes}
                            onChange={(e) => setEditObservacoes(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div className="mt-5 flex flex-wrap gap-3">
                        <button
                          type="submit"
                          disabled={salvando}
                          className="rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          {salvando ? 'Salvando...' : 'Salvar alterações'}
                        </button>

                        <button
                          type="button"
                          onClick={cancelarEdicao}
                          disabled={salvando}
                          className="rounded-xl border border-slate-400 bg-white px-5 py-3 font-bold text-slate-800 hover:bg-slate-100"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  )
                }

                return (
                  <div
                    key={conta.id}
                    className={`rounded-xl border-2 p-5 ${
                      status === 'Vencida'
                        ? 'border-red-300 bg-red-50'
                        : proximaDoVencimento
                          ? 'border-amber-300 bg-amber-50'
                          : 'border-slate-300 bg-slate-50'
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row">
                      <div>
                        <h3 className="text-lg font-bold text-slate-950">
                          {conta.bill_name}
                        </h3>

                        <p className="mt-1 text-sm font-medium text-slate-800">
                          Vencimento:{' '}
                          {new Date(conta.due_date + 'T12:00:00').toLocaleDateString('pt-BR')}
                        </p>

                        {conta.notes && (
                          <p className="mt-2 text-sm font-medium text-slate-800">
                            Observações: {conta.notes}
                          </p>
                        )}

                        {proximaDoVencimento && (
                          <p className="mt-2 text-sm font-bold text-amber-900">
                            Atenção: vencimento próximo!
                          </p>
                        )}
                      </div>

                      <span className={`h-fit rounded-full px-3 py-1 text-sm font-bold ${coresStatus[status]}`}>
                        {status}
                      </span>
                    </div>

                    <div className="mt-5 grid gap-4 sm:grid-cols-3">
                      <div className="rounded-lg bg-white p-3">
                        <p className="text-xs font-bold text-slate-700">
                          Valor previsto
                        </p>
                        <p className="mt-1 font-bold text-slate-950">
                          {moeda(Number(conta.expected_amount))}
                        </p>
                      </div>

                      <div className="rounded-lg bg-white p-3">
                        <p className="text-xs font-bold text-slate-700">
                          Valor pago
                        </p>
                        <p className="mt-1 font-bold text-emerald-800">
                          {moeda(pago)}
                        </p>
                      </div>

                      <div className="rounded-lg bg-white p-3">
                        <p className="text-xs font-bold text-slate-700">
                          Falta pagar
                        </p>
                        <p className={`mt-1 font-bold ${
                          status === 'Vencida' ? 'text-red-800' : 'text-orange-800'
                        }`}>
                          {moeda(pendente)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 h-3 overflow-hidden rounded-full border border-slate-300 bg-slate-200">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${Math.min(100, percentual)}%` }}
                      />
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => iniciarEdicao(conta)}
                        disabled={salvando}
                        className="rounded-lg border border-blue-300 bg-blue-100 px-4 py-2 text-sm font-bold text-blue-900 hover:bg-blue-200 disabled:opacity-50"
                      >
                        ✏️ Editar conta
                      </button>

                      <button
                        type="button"
                        onClick={() => excluirConta(conta)}
                        disabled={salvando || possuiPagamento}
                        title={
                          possuiPagamento
                            ? 'Esta conta possui pagamentos e está protegida.'
                            : 'Excluir conta'
                        }
                        className="rounded-lg border border-red-300 bg-red-100 px-4 py-2 text-sm font-bold text-red-900 hover:bg-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        🗑️ {possuiPagamento ? 'Exclusão protegida' : 'Excluir conta'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-2 text-xl font-bold text-slate-950">
            Histórico de pagamentos
          </h2>

          <p className="mb-5 text-sm font-medium text-slate-700">
            Os pagamentos registrados aparecem aqui.
          </p>

          {carregando ? (
            <p className="font-medium text-slate-700">Carregando histórico...</p>
          ) : pagamentos.length === 0 ? (
            <p className="font-medium text-slate-700">
              Nenhum pagamento registrado no histórico ainda.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[550px] text-left">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-sm font-bold text-slate-800">
                    <th className="pb-3 pr-4">Data</th>
                    <th className="pb-3 pr-4">Conta</th>
                    <th className="pb-3 text-right">Valor pago</th>
                  </tr>
                </thead>

                <tbody>
                  {pagamentos.map((pagamento) => {
                    const conta = contas.find(
                      (item) => item.id === pagamento.fixed_bill_id
                    )

                    return (
                      <tr key={pagamento.id} className="border-b border-slate-200">
                        <td className="py-4 pr-4 text-sm font-medium text-slate-800">
                          {new Date(pagamento.paid_at).toLocaleString('pt-BR')}
                        </td>
                        <td className="py-4 pr-4 font-bold text-slate-950">
                          {conta?.bill_name || 'Conta não encontrada'}
                        </td>
                        <td className="py-4 text-right font-bold text-emerald-800">
                          {moeda(Number(pagamento.amount))}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="mt-8 pb-4 text-center text-sm font-medium text-slate-600">
          Financeiro - João
        </footer>

      </div>
    </main>
  )
}
