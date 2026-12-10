
'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'

type Servico = {
  id: string
  customer_name: string
  order_number: string | null
  service_description: string
  total_amount: number
  parts_cost: number
  other_costs: number
  notes: string | null
  created_at: string
}

type Recebimento = {
  id: string
  service_id: string | null
  received_at: string
  received_amount: number
  parts_cost: number
  other_costs: number
  profit: number
  notes: string | null
}

function dataHoraLocal() {
  const agora = new Date()
  const local = new Date(
    agora.getTime() - agora.getTimezoneOffset() * 60000
  )

  return local.toISOString().slice(0, 16)
}

export default function HistoricoPage() {
  const [supabase] = useState(() => createClient())

  const [servicos, setServicos] = useState<Servico[]>([])
  const [recebimentos, setRecebimentos] = useState<Recebimento[]>([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [servicoAberto, setServicoAberto] = useState<string | null>(null)

  const [servicoSelecionado, setServicoSelecionado] =
    useState<Servico | null>(null)

  const [valorRecebido, setValorRecebido] = useState('')
  const [dataRecebimento, setDataRecebimento] = useState(dataHoraLocal())
  const [observacoesRecebimento, setObservacoesRecebimento] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [mensagem, setMensagem] = useState('')

  async function carregarDados() {
    setCarregando(true)
    setErro('')

    const [servicosResult, recebimentosResult] = await Promise.all([
      supabase
        .from('service_orders')
        .select('*')
        .order('created_at', { ascending: false }),

      supabase
        .from('service_receipts')
        .select('*')
        .order('received_at', { ascending: false }),
    ])

    if (servicosResult.error) {
      setErro('Não foi possível carregar os serviços.')
      setServicos([])
      setRecebimentos([])
    } else if (recebimentosResult.error) {
      setErro('Não foi possível carregar os recebimentos.')
      setServicos((servicosResult.data || []) as Servico[])
      setRecebimentos([])
    } else {
      setServicos((servicosResult.data || []) as Servico[])
      setRecebimentos((recebimentosResult.data || []) as Recebimento[])
    }

    setCarregando(false)
  }

  useEffect(() => {
    carregarDados()
  }, [])

  const dinheiro = (valor: number) =>
    Number(valor).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    })

  const dataFormatada = (data: string) =>
    new Date(data).toLocaleDateString('pt-BR')

  const dataHoraFormatada = (data: string) =>
    new Date(data).toLocaleString('pt-BR')

  function recebimentosDoServico(serviceId: string) {
    return recebimentos.filter(
      (item) => item.service_id === serviceId
    )
  }

  function totalRecebido(serviceId: string) {
    return recebimentosDoServico(serviceId).reduce(
      (soma, item) => soma + Number(item.received_amount),
      0
    )
  }

  function abrirModal(servico: Servico) {
    setServicoSelecionado(servico)
    setValorRecebido('')
    setDataRecebimento(dataHoraLocal())
    setObservacoesRecebimento('')
    setMensagem('')
  }

  function fecharModal() {
    if (salvando) return

    setServicoSelecionado(null)
    setMensagem('')
  }

  async function salvarRecebimento() {
    if (!servicoSelecionado) return

    const valor = Number(valorRecebido.replace(',', '.'))

    if (!Number.isFinite(valor) || valor <= 0) {
      setMensagem('Informe um valor válido maior que zero.')
      return
    }

    if (!dataRecebimento) {
      setMensagem('Informe a data do recebimento.')
      return
    }

    setSalvando(true)
    setMensagem('')

    try {
      const {
        data: mesFechado,
        error: erroFechamento,
      } = await supabase.rpc('is_month_closed', {
        p_date: dataRecebimento.slice(0, 10),
      })

      if (erroFechamento) {
        setMensagem('Não foi possível verificar o fechamento do mês.')
        return
      }

      if (mesFechado) {
        setMensagem(
          'Este mês está fechado. Reabra o mês para registrar recebimentos.'
        )
        return
      }

      const recebido = totalRecebido(servicoSelecionado.id)
      const saldo =
        Number(servicoSelecionado.total_amount) - recebido

      if (valor > saldo + 0.001) {
        setMensagem(
          `O valor informado ultrapassa o saldo de ${dinheiro(saldo)}.`
        )
        return
      }

      const { error } = await supabase.rpc('add_service_receipt', {
        p_service_id: servicoSelecionado.id,
        p_received_amount: valor,
        p_received_at: new Date(dataRecebimento).toISOString(),
        p_notes: observacoesRecebimento.trim() || null,
      })

      if (error) {
        if (error.message.includes('Este mês está fechado')) {
          setMensagem(
            'Este mês está fechado. Reabra o mês para registrar recebimentos.'
          )
        } else {
          setMensagem(
            error.message || 'Não foi possível salvar o recebimento.'
          )
        }

        return
      }

      setServicoSelecionado(null)
      await carregarDados()

    } catch {
      setMensagem('Ocorreu um erro ao registrar o recebimento.')
    } finally {
      setSalvando(false)
    }
  }

  const servicosFiltrados = servicos.filter((servico) => {
    const termo = busca.toLowerCase()

    return (
      servico.customer_name.toLowerCase().includes(termo) ||
      (servico.order_number || '').toLowerCase().includes(termo) ||
      servico.service_description.toLowerCase().includes(termo)
    )
  })

  const valorTotalServicos = servicos.reduce(
    (soma, item) => soma + Number(item.total_amount),
    0
  )

  const lucroPrevisto = servicos.reduce(
    (soma, item) =>
      soma +
      Number(item.total_amount) -
      Number(item.parts_cost) -
      Number(item.other_costs),
    0
  )

  const totalRecebidoGeral = recebimentos.reduce(
    (soma, item) => soma + Number(item.received_amount),
    0
  )

  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-10">
      <div className="mx-auto max-w-6xl">

        <header className="mb-8">
          <Link
            href="/dashboard"
            className="mb-5 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <span className="text-lg">←</span>
            Voltar ao Dashboard
          </Link>

          <p className="text-sm font-semibold text-emerald-600">
            FINANCEIRO - JOÃO
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Histórico de serviços
          </h1>

          <p className="mt-2 text-slate-500">
            Consulte serviços, recebimentos e valores pendentes.
          </p>
        </header>

        <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Serviços cadastrados
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {servicos.length}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Valor total dos serviços
            </p>
            <p className="mt-2 text-xl font-bold text-blue-700">
              {dinheiro(valorTotalServicos)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Total recebido
            </p>
            <p className="mt-2 text-xl font-bold text-emerald-600">
              {dinheiro(totalRecebidoGeral)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Lucro previsto
            </p>
            <p className="mt-2 text-xl font-bold text-emerald-600">
              {dinheiro(lucroPrevisto)}
            </p>
          </div>

        </section>

        <section className="rounded-2xl bg-white p-5 shadow-sm md:p-6">

          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-800">
              Serviços cadastrados
            </h2>

            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por cliente, OS ou serviço..."
              className="mt-4 w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
            />
          </div>

          {carregando && (
            <p className="py-10 text-center text-slate-500">
              Carregando serviços...
            </p>
          )}

          {!carregando && erro && (
            <p className="rounded-xl bg-red-50 p-4 text-center text-red-700">
              {erro}
            </p>
          )}

          {!carregando && !erro && servicosFiltrados.length === 0 && (
            <p className="py-10 text-center text-slate-500">
              Nenhum serviço encontrado.
            </p>
          )}

          {!carregando && !erro && servicosFiltrados.length > 0 && (
            <div className="space-y-4">

              {servicosFiltrados.map((servico) => {
                const lucro =
                  Number(servico.total_amount) -
                  Number(servico.parts_cost) -
                  Number(servico.other_costs)

                const recebido = totalRecebido(servico.id)

                const saldo = Math.max(
                  0,
                  Number(servico.total_amount) - recebido
                )

                const aberto = servicoAberto === servico.id

                const pagamentos = recebimentosDoServico(servico.id)

                return (
                  <div
                    key={servico.id}
                    className="overflow-hidden rounded-xl border border-slate-200"
                  >

                    <button
                      type="button"
                      onClick={() =>
                        setServicoAberto(aberto ? null : servico.id)
                      }
                      className="w-full p-4 text-left transition hover:bg-slate-50 md:p-5"
                    >

                      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">

                        <div>
                          <p className="font-bold text-slate-900">
                            {servico.customer_name}
                          </p>

                          <p className="mt-1 text-sm text-slate-500">
                            OS: {servico.order_number || 'Não informada'}
                          </p>

                          <p className="mt-1 text-sm text-slate-600">
                            {servico.service_description}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-5 md:justify-end">

                          <div>
                            <p className="text-xs text-slate-500">
                              Valor do serviço
                            </p>
                            <p className="font-bold text-slate-900">
                              {dinheiro(Number(servico.total_amount))}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Recebido
                            </p>
                            <p className="font-bold text-emerald-600">
                              {dinheiro(recebido)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Falta receber
                            </p>
                            <p className="font-bold text-orange-600">
                              {dinheiro(saldo)}
                            </p>
                          </div>

                          <span className="text-slate-400">
                            {aberto ? '▲' : '▼'}
                          </span>

                        </div>
                      </div>

                    </button>

                    {aberto && (
                      <div className="border-t border-slate-200 bg-slate-50 p-5">

                        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">

                          <div>
                            <p className="text-xs text-slate-500">
                              Data do cadastro
                            </p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {dataFormatada(servico.created_at)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Custo das peças
                            </p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {dinheiro(Number(servico.parts_cost))}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Outros custos
                            </p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {dinheiro(Number(servico.other_costs))}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Valor total
                            </p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {dinheiro(Number(servico.total_amount))}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Lucro previsto
                            </p>
                            <p className="mt-1 font-semibold text-emerald-600">
                              {dinheiro(lucro)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Saldo pendente
                            </p>
                            <p className="mt-1 font-semibold text-orange-600">
                              {dinheiro(saldo)}
                            </p>
                          </div>

                        </div>

                        {servico.notes && (
                          <div className="mt-5 border-t border-slate-200 pt-4">
                            <p className="text-xs text-slate-500">
                              Observações do serviço
                            </p>
                            <p className="mt-1 text-sm text-slate-700">
                              {servico.notes}
                            </p>
                          </div>
                        )}

                        <div className="mt-6 border-t border-slate-200 pt-5">

                          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                            <h3 className="text-lg font-bold text-slate-800">
                              Recebimentos
                            </h3>

                            {saldo > 0 && (
                              <button
                                type="button"
                                onClick={() => abrirModal(servico)}
                                className="rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white transition hover:bg-emerald-700"
                              >
                                + Adicionar recebimento
                              </button>
                            )}

                            {saldo <= 0 && (
                              <span className="rounded-xl bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-700">
                                Serviço totalmente recebido
                              </span>
                            )}
                          </div>

                          {pagamentos.length === 0 ? (
                            <p className="mt-4 rounded-xl bg-white p-4 text-sm text-slate-500">
                              Nenhum recebimento registrado para este serviço.
                            </p>
                          ) : (
                            <div className="mt-4 space-y-3">

                              {pagamentos.map((pagamento) => (
                                <div
                                  key={pagamento.id}
                                  className="rounded-xl border border-slate-200 bg-white p-4"
                                >

                                  <div className="flex flex-col justify-between gap-3 sm:flex-row">

                                    <div>
                                      <p className="font-bold text-emerald-700">
                                        {dinheiro(Number(pagamento.received_amount))}
                                      </p>

                                      <p className="mt-1 text-xs text-slate-500">
                                        {dataHoraFormatada(pagamento.received_at)}
                                      </p>
                                    </div>

                                    <div className="text-sm text-slate-600">
                                      <p>
                                        Peças: {dinheiro(Number(pagamento.parts_cost))}
                                      </p>
                                      <p>
                                        Outros custos: {dinheiro(Number(pagamento.other_costs))}
                                      </p>
                                      <p className="mt-1 font-semibold text-emerald-700">
                                        Lucro: {dinheiro(Number(pagamento.profit))}
                                      </p>
                                    </div>

                                  </div>

                                  {pagamento.notes && (
                                    <p className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
                                      {pagamento.notes}
                                    </p>
                                  )}

                                </div>
                              ))}

                            </div>
                          )}

                        </div>

                      </div>
                    )}

                  </div>
                )
              })}

            </div>
          )}

        </section>
      </div>

      {servicoSelecionado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">

          <div className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">

            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Adicionar recebimento
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {servicoSelecionado.customer_name}
                </p>
              </div>

              <button
                type="button"
                onClick={fecharModal}
                disabled={salvando}
                className="text-xl text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-3">

              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">
                  Valor do serviço
                </p>
                <p className="mt-1 font-bold text-slate-800">
                  {dinheiro(Number(servicoSelecionado.total_amount))}
                </p>
              </div>

              <div className="rounded-xl bg-orange-50 p-3">
                <p className="text-xs text-orange-700">
                  Falta receber
                </p>
                <p className="mt-1 font-bold text-orange-700">
                  {dinheiro(
                    Number(servicoSelecionado.total_amount) -
                    totalRecebido(servicoSelecionado.id)
                  )}
                </p>
              </div>

            </div>

            <div className="space-y-4">

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Valor recebido (R$)
                </label>

                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={valorRecebido}
                  onChange={(e) => setValorRecebido(e.target.value)}
                  placeholder="Ex.: 500,00"
                  className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Data do recebimento
                </label>

                <input
                  type="datetime-local"
                  value={dataRecebimento}
                  onChange={(e) => setDataRecebimento(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Observações (opcional)
                </label>

                <textarea
                  value={observacoesRecebimento}
                  onChange={(e) => setObservacoesRecebimento(e.target.value)}
                  placeholder="Ex.: Pagamento via Pix..."
                  rows={3}
                  className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>

              {mensagem && (
                <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {mensagem}
                </p>
              )}

              <div className="flex flex-col gap-3 pt-2 sm:flex-row">

                <button
                  type="button"
                  onClick={fecharModal}
                  disabled={salvando}
                  className="flex-1 rounded-xl border border-slate-300 px-4 py-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  onClick={salvarRecebimento}
                  disabled={salvando}
                  className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {salvando ? 'Salvando...' : 'Salvar recebimento'}
                </button>

              </div>

            </div>

          </div>
        </div>
      )}

    </main>
  )
}
