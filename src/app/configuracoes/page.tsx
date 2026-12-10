
'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'

export default function ConfiguracoesPage() {
  const supabase = createClient()

  const [contas, setContas] = useState('65')
  const [pessoal, setPessoal] = useState('20')
  const [cofre, setCofre] = useState('15')

  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState(false)

  useEffect(() => {
    async function carregarConfiguracoes() {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        setMensagem('Usuário não autenticado.')
        setErro(true)
        setCarregando(false)
        return
      }

      const { data, error } = await supabase
        .from('financial_settings')
        .select('bills_percentage, personal_percentage, vault_percentage')
        .eq('user_id', user.id)
        .maybeSingle()

      if (error) {
        setMensagem('Erro ao carregar as configurações.')
        setErro(true)
      } else if (data) {
        setContas(String(Number(data.bills_percentage) * 100))
        setPessoal(String(Number(data.personal_percentage) * 100))
        setCofre(String(Number(data.vault_percentage) * 100))
      }

      setCarregando(false)
    }

    carregarConfiguracoes()
  }, [])

  const numeroContas = Number(contas)
  const numeroPessoal = Number(pessoal)
  const numeroCofre = Number(cofre)

  const soma =
    numeroContas + numeroPessoal + numeroCofre

  async function salvarConfiguracoes(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault()

    setMensagem('')
    setErro(false)

    if (
      !Number.isFinite(numeroContas) ||
      !Number.isFinite(numeroPessoal) ||
      !Number.isFinite(numeroCofre) ||
      numeroContas < 0 ||
      numeroPessoal < 0 ||
      numeroCofre < 0
    ) {
      setMensagem('Informe percentuais válidos.')
      setErro(true)
      return
    }

    if (Math.abs(soma - 100) > 0.001) {
      setMensagem(
        `A soma dos percentuais precisa ser 100%. Atualmente está em ${soma.toFixed(2)}%.`
      )
      setErro(true)
      return
    }

    setSalvando(true)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setMensagem('Usuário não autenticado.')
      setErro(true)
      setSalvando(false)
      return
    }

    const valores = {
      bills_percentage: numeroContas / 100,
      personal_percentage: numeroPessoal / 100,
      vault_percentage: numeroCofre / 100,
    }

    const { data: existente, error: buscaErro } = await supabase
      .from('financial_settings')
      .select('user_id')
      .eq('user_id', user.id)
      .maybeSingle()

    if (buscaErro) {
      setMensagem('Não foi possível consultar as configurações.')
      setErro(true)
      setSalvando(false)
      return
    }

    let resultado

    if (existente) {
      resultado = await supabase
        .from('financial_settings')
        .update(valores)
        .eq('user_id', user.id)
    } else {
      resultado = await supabase
        .from('financial_settings')
        .insert({
          user_id: user.id,
          ...valores,
        })
    }

    if (resultado.error) {
      setMensagem('Não foi possível salvar as configurações.')
      setErro(true)
    } else {
      setMensagem('Configurações salvas com sucesso!')
      setErro(false)
    }

    setSalvando(false)
  }

  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-8">
      <div className="mx-auto max-w-4xl">

        <header className="mb-8">
          <Link
            href="/dashboard"
            className="text-sm font-semibold text-emerald-700 hover:underline"
          >
            ← Voltar ao painel
          </Link>

          <p className="mt-5 text-sm font-semibold text-emerald-600">
            FINANCEIRO - JOÃO
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Configurações financeiras
          </h1>

          <p className="mt-2 text-slate-500">
            Defina como o lucro dos serviços será dividido.
          </p>
        </header>

        <section className="rounded-2xl bg-white p-6 shadow-sm md:p-8">
          <h2 className="text-xl font-bold text-slate-800">
            Divisão dos lucros
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Os percentuais serão aplicados sobre o lucro de cada
            recebimento, depois de descontados os custos.
          </p>

          {carregando ? (
            <p className="mt-8 text-slate-500">
              Carregando configurações...
            </p>
          ) : (
            <form
              onSubmit={salvarConfiguracoes}
              className="mt-8 space-y-6"
            >
              <div>
                <label className="mb-2 block font-semibold text-slate-700">
                  Reserva para contas fixas
                </label>

                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={contas}
                    onChange={(e) => setContas(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-4 pr-12 text-lg font-semibold text-slate-800 outline-none focus:border-emerald-500"
                  />

                  <span className="absolute right-4 top-4 text-lg text-slate-500">
                    %
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-2 block font-semibold text-slate-700">
                  Saldo pessoal
                </label>

                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={pessoal}
                    onChange={(e) => setPessoal(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-4 pr-12 text-lg font-semibold text-slate-800 outline-none focus:border-emerald-500"
                  />

                  <span className="absolute right-4 top-4 text-lg text-slate-500">
                    %
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-2 block font-semibold text-slate-700">
                  Cofre
                </label>

                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={cofre}
                    onChange={(e) => setCofre(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-4 pr-12 text-lg font-semibold text-slate-800 outline-none focus:border-emerald-500"
                  />

                  <span className="absolute right-4 top-4 text-lg text-slate-500">
                    %
                  </span>
                </div>
              </div>

              <div className={`rounded-xl p-5 ${
                Math.abs(soma - 100) < 0.001
                  ? 'bg-emerald-50'
                  : 'bg-red-50'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">
                    Soma dos percentuais
                  </span>

                  <span className={`text-2xl font-bold ${
                    Math.abs(soma - 100) < 0.001
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }`}>
                    {Number.isFinite(soma) ? soma.toFixed(2) : '0.00'}%
                  </span>
                </div>

                <p className="mt-2 text-sm text-slate-500">
                  A soma precisa ser exatamente 100% para salvar.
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

              <button
                type="submit"
                disabled={salvando}
                className="w-full rounded-xl bg-emerald-600 px-5 py-4 font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
              >
                {salvando
                  ? 'Salvando...'
                  : 'Salvar configurações'}
              </button>
            </form>
          )}
        </section>

        <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h3 className="font-bold text-amber-900">
            Atenção
          </h3>

          <p className="mt-2 text-sm leading-relaxed text-amber-800">
            Alterar os percentuais não modifica as distribuições
            de lucros anteriores. A nova divisão será utilizada
            nos próximos recebimentos cadastrados.
          </p>
        </section>

      </div>
    </main>
  )
}
