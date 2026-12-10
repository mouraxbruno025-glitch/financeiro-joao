
'use client'

import Link from 'next/link'
import { useState } from 'react'
import { createClient } from '@/lib/supabase'

export default function ServicosPage() {
  const [cliente, setCliente] = useState('')
  const [os, setOs] = useState('')
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [pecas, setPecas] = useState('')
  const [outros, setOutros] = useState('')
  const [observacoes, setObservacoes] = useState('')

  const [salvando, setSalvando] = useState(false)
  const [mensagem, setMensagem] = useState('')

  const supabase = createClient()

  const total = Number(valor) || 0
  const custoPecas = Number(pecas) || 0
  const outrosCustos = Number(outros) || 0

  const lucro = total - custoPecas - outrosCustos

  const contas = Math.max(0, lucro) * 0.65
  const pessoal = Math.max(0, lucro) * 0.20
  const cofre = Math.max(0, lucro) * 0.15

  const dinheiro = (value: number) =>
    value.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    })

  async function salvarServico() {
    setMensagem('')

    if (!cliente.trim() || !descricao.trim() || total <= 0) {
      setMensagem(
        'Preencha o cliente, a descrição e um valor maior que zero.'
      )
      return
    }

    if (custoPecas < 0 || outrosCustos < 0) {
      setMensagem('Os custos não podem ser negativos.')
      return
    }

    if (custoPecas + outrosCustos > total) {
      setMensagem(
        'Os custos não podem ser maiores que o valor total do serviço.'
      )
      return
    }

    try {
      setSalvando(true)

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError || !user) {
        throw new Error(
          'Sua sessão expirou. Entre novamente no sistema.'
        )
      }

      const { error } = await supabase
        .from('service_orders')
        .insert({
          user_id: user.id,
          customer_name: cliente.trim(),
          order_number: os.trim() || null,
          service_description: descricao.trim(),
          total_amount: total,
          parts_cost: custoPecas,
          other_costs: outrosCustos,
          notes: observacoes.trim() || null,
        })

      if (error) {
        throw error
      }

      setMensagem('Serviço cadastrado com sucesso!')

      setCliente('')
      setOs('')
      setDescricao('')
      setValor('')
      setPecas('')
      setOutros('')
      setObservacoes('')
    } catch (error) {
      setMensagem(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o serviço.'
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-10">
      <div className="mx-auto max-w-5xl">

        <Link
          href="/dashboard"
          className="mb-5 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          <span className="text-lg">←</span>
          Voltar ao Dashboard
        </Link>

        <header className="mb-8">
          <p className="text-sm font-semibold text-emerald-600">
            FINANCEIRO - JOÃO
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Cadastro de serviços
          </h1>

          <p className="mt-2 text-slate-500">
            Registre seus serviços e acompanhe a distribuição do lucro.
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-3">

          <section className="rounded-2xl bg-white p-6 shadow-sm lg:col-span-2">
            <h2 className="mb-6 text-xl font-bold text-slate-800">
              Dados do serviço
            </h2>

            <div className="space-y-5">

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Nome do cliente
                </label>

                <input
                  value={cliente}
                  onChange={(e) => setCliente(e.target.value)}
                  placeholder="Nome do cliente"
                  className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Número da OS
                </label>

                <input
                  value={os}
                  onChange={(e) => setOs(e.target.value)}
                  placeholder="Ex: 00125"
                  className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Descrição do serviço
                </label>

                <input
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Ex: Troca de tela iPhone 13"
                  className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Valor total do serviço (R$)
                  </label>

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Custo total das peças (R$)
                  </label>

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={pecas}
                    onChange={(e) => setPecas(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>

              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Outros custos (R$)
                </label>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={outros}
                  onChange={(e) => setOutros(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Observações
                </label>

                <textarea
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Informações adicionais..."
                  rows={3}
                  className="w-full rounded-xl border border-slate-300 p-3 text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-sm text-slate-500">
                  Lucro previsto do serviço
                </p>

                <p className={`mt-1 text-2xl font-bold ${lucro >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                  {dinheiro(lucro)}
                </p>
              </div>

              <button
                type="button"
                onClick={salvarServico}
                disabled={salvando}
                className="w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {salvando ? 'Salvando...' : 'Salvar serviço'}
              </button>

              {mensagem && (
                <p className="rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-700">
                  {mensagem}
                </p>
              )}

            </div>
          </section>

          <aside className="space-y-5">

            <div className="rounded-2xl bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-lg font-bold text-slate-800">
                Distribuição do lucro
              </h2>

              <div className="space-y-5">

                <div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Contas fixas</span>
                    <strong>65%</strong>
                  </div>

                  <p className="mt-1 text-xl font-bold text-blue-700">
                    {dinheiro(contas)}
                  </p>

                  <div className="mt-2 h-2 rounded-full bg-slate-100">
                    <div
                      className="h-2 rounded-full bg-blue-600"
                      style={{ width: '65%' }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Pessoal</span>
                    <strong>20%</strong>
                  </div>

                  <p className="mt-1 text-xl font-bold text-amber-600">
                    {dinheiro(pessoal)}
                  </p>

                  <div className="mt-2 h-2 rounded-full bg-slate-100">
                    <div
                      className="h-2 rounded-full bg-amber-500"
                      style={{ width: '20%' }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Cofre</span>
                    <strong>15%</strong>
                  </div>

                  <p className="mt-1 text-xl font-bold text-emerald-600">
                    {dinheiro(cofre)}
                  </p>

                  <div className="mt-2 h-2 rounded-full bg-slate-100">
                    <div
                      className="h-2 rounded-full bg-emerald-600"
                      style={{ width: '15%' }}
                    />
                  </div>
                </div>

              </div>
            </div>

            <div className="rounded-2xl bg-slate-900 p-6 text-white">
              <p className="text-sm text-slate-400">
                Resumo financeiro
              </p>

              <div className="mt-4 space-y-3 text-sm">

                <div className="flex justify-between">
                  <span>Valor do serviço</span>
                  <span>{dinheiro(total)}</span>
                </div>

                <div className="flex justify-between">
                  <span>Peças</span>
                  <span>{dinheiro(custoPecas)}</span>
                </div>

                <div className="flex justify-between">
                  <span>Outros custos</span>
                  <span>{dinheiro(outrosCustos)}</span>
                </div>

                <div className="border-t border-slate-700 pt-3">
                  <div className="flex justify-between font-bold">
                    <span>Lucro</span>
                    <span>{dinheiro(lucro)}</span>
                  </div>
                </div>

              </div>
            </div>

          </aside>
        </div>
      </div>
    </main>
  )
}
