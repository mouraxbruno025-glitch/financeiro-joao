
import Link from 'next/link'
import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'

type Movimentacao = {
  id: string
  data: string
  tipo: 'entrada' | 'retirada'
  descricao: string
  valor: number
}

function moeda(valor: number) {
  return valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}

function dataFormatada(data: string) {
  return new Date(`${data.slice(0, 10)}T12:00:00`).toLocaleDateString(
    'pt-BR',
    { timeZone: 'America/Sao_Paulo' }
  )
}

export default async function CofrePage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/')
  }

  const [distribuicoes, retiradas] = await Promise.all([
    supabase
      .from('profit_distributions')
      .select('id, vault_amount, created_at'),

    supabase
      .from('expenses')
      .select('id, description, amount, expense_date, notes')
      .eq('expense_type', 'vault_withdrawal'),
  ])

  const erro = distribuicoes.error || retiradas.error

  const movimentacoes: Movimentacao[] = []

  // Entradas destinadas ao cofre
  for (const item of distribuicoes.data || []) {
    const valor = Number(item.vault_amount || 0)

    if (valor > 0) {
      movimentacoes.push({
        id: `entrada-${item.id}`,
        data: item.created_at,
        tipo: 'entrada',
        descricao: 'Parte do lucro destinada ao cofre',
        valor,
      })
    }
  }

  // Retiradas realizadas do cofre
  for (const item of retiradas.data || []) {
    const valor = Number(item.amount || 0)

    if (valor > 0) {
      movimentacoes.push({
        id: `retirada-${item.id}`,
        data: item.expense_date,
        tipo: 'retirada',
        descricao: item.description || 'Retirada do cofre',
        valor,
      })
    }
  }

  // Ordena por data. Quando a data é igual, mostra entradas primeiro.
  movimentacoes.sort((a, b) => {
    const diferenca = a.data.slice(0, 10).localeCompare(
      b.data.slice(0, 10)
    )

    if (diferenca !== 0) return diferenca

    if (a.tipo === b.tipo) return 0

    return a.tipo === 'entrada' ? -1 : 1
  })

  // Calcula o saldo depois de cada movimentação
  let saldo = 0

  const historico = movimentacoes.map((item) => {
    if (item.tipo === 'entrada') {
      saldo += item.valor
    } else {
      saldo -= item.valor
    }

    return {
      ...item,
      saldo,
    }
  })

  const totalEntradas = movimentacoes
    .filter((item) => item.tipo === 'entrada')
    .reduce((total, item) => total + item.valor, 0)

  const totalRetiradas = movimentacoes
    .filter((item) => item.tipo === 'retirada')
    .reduce((total, item) => total + item.valor, 0)

  const saldoAtual = totalEntradas - totalRetiradas

  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-8">
      <div className="mx-auto max-w-7xl">

        <header className="mb-8">
          <Link
            href="/dashboard"
            className="text-sm font-semibold text-emerald-700 hover:underline"
          >
            ← Voltar para o painel
          </Link>

          <p className="mt-6 text-sm font-semibold text-emerald-600">
            FINANCEIRO - JOÃO
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Histórico do cofre
          </h1>

          <p className="mt-2 text-slate-500">
            Acompanhe tudo que entrou e saiu do seu dinheiro guardado.
          </p>
        </header>

        {erro && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Não foi possível carregar o histórico. Confira a conexão com o Supabase.
          </div>
        )}

        <section className="mb-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">

          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Saldo atual do cofre
            </p>

            <p className={`mt-3 text-2xl font-bold ${
              saldoAtual < 0 ? 'text-red-600' : 'text-amber-700'
            }`}>
              {moeda(saldoAtual)}
            </p>

            <p className="mt-2 text-xs text-slate-400">
              Entradas menos retiradas
            </p>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Total que entrou
            </p>

            <p className="mt-3 text-2xl font-bold text-emerald-700">
              {moeda(totalEntradas)}
            </p>

            <p className="mt-2 text-xs text-slate-400">
              Valores destinados ao cofre
            </p>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">
              Total retirado
            </p>

            <p className="mt-3 text-2xl font-bold text-red-600">
              {moeda(totalRetiradas)}
            </p>

            <p className="mt-2 text-xs text-slate-400">
              Retiradas registradas
            </p>
          </div>

        </section>

        <section className="rounded-2xl bg-white p-6 shadow-sm md:p-8">

          <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-bold text-slate-800">
                Movimentações
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Histórico de entradas e retiradas do cofre.
              </p>
            </div>

            <span className="text-sm text-slate-400">
              {historico.length} movimentação(ões)
            </span>
          </div>

          {historico.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-10 text-center">
              <p className="text-3xl">🔒</p>

              <h3 className="mt-3 font-bold text-slate-700">
                Nenhuma movimentação ainda
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                Quando houver valores destinados ou retirados do cofre,
                eles aparecerão aqui.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="px-4 py-4">Data</th>
                    <th className="px-4 py-4">Movimentação</th>
                    <th className="px-4 py-4">Descrição</th>
                    <th className="px-4 py-4 text-right">Valor</th>
                    <th className="px-4 py-4 text-right">Saldo após</th>
                  </tr>
                </thead>

                <tbody>
                  {historico.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-slate-100 hover:bg-slate-50"
                    >
                      <td className="px-4 py-4 text-sm text-slate-600">
                        {dataFormatada(item.data)}
                      </td>

                      <td className="px-4 py-4">
                        {item.tipo === 'entrada' ? (
                          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                            Entrada
                          </span>
                        ) : (
                          <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                            Retirada
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-4 text-sm text-slate-700">
                        {item.descricao}
                      </td>

                      <td className={`px-4 py-4 text-right text-sm font-bold ${
                        item.tipo === 'entrada'
                          ? 'text-emerald-700'
                          : 'text-red-600'
                      }`}>
                        {item.tipo === 'entrada' ? '+' : '-'}
                        {moeda(item.valor)}
                      </td>

                      <td className="px-4 py-4 text-right text-sm font-bold text-slate-800">
                        {moeda(item.saldo)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        </section>

        <footer className="mt-8 text-center text-sm text-slate-400">
          Financeiro - João
        </footer>

      </div>
    </main>
  )
}
