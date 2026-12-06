import { randomUUID } from 'node:crypto'
import type { Loan, Snapshot } from '../shared/loan.ts'
import { STOCK } from './seed.ts'
import { store } from './store.ts'
import { HttpError } from './http.ts'

export async function listLoans(url: URL): Promise<Snapshot> {
  const statuses = url.searchParams.getAll('status')

  if (statuses.length > 1) {
    throw new HttpError(400, 'INVALID_FILTER', 'Укажите один статус.')
  }

  const status = statuses[0] ?? 'all'

  if (status !== 'all' && status !== 'active' && status !== 'returned') {
    throw new HttpError(400, 'INVALID_FILTER', 'Некорректный статус.')
  }

  const loans = await store.list()

  return {
    stock: STOCK,
    loans: status === 'all'
      ? loans
      : loans.filter(loan => loan.status === status)
  }
}

export async function createLoan(body: unknown): Promise<Loan> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'INVALID_INPUT', 'Некорректные данные.')
  }

  const input = body as Record<string, unknown>
  const borrower = input.borrower
  const quantity = input.quantity

  if (
    typeof borrower !== 'string' ||
    borrower.trim() === '' ||
    typeof quantity !== 'number' ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 3
  ) {
    throw new HttpError(400, 'INVALID_INPUT', 'Проверьте имя и количество.')
  }

  return store.edit(loans => {
    const issued = loans
      .filter(loan => loan.status === 'active')
      .reduce((sum, loan) => sum + loan.quantity, 0)

    if (quantity > STOCK - issued) {
      throw new HttpError(409, 'NOT_ENOUGH_STOCK', 'Недостаточно микрофонов.')
    }

    const loan: Loan = {
      id: randomUUID(),
      borrower: borrower.trim(),
      quantity,
      status: 'active'
    }

    loans.push(loan)
    return loan
  })
}

export async function returnLoan(id: string, body: unknown): Promise<Loan> {
  if (
    typeof body !== 'object' ||
    body === null ||
    Array.isArray(body) ||
    (body as Record<string, unknown>).status !== 'returned'
  ) {
    throw new HttpError(400, 'INVALID_RETURN', 'Некорректный статус возврата.')
  }

  return store.edit(loans => {
    const loan = loans.find(item => item.id === id)

    if (!loan) {
      throw new HttpError(404, 'NOT_FOUND', 'Выдача не найдена.')
    }

    loan.status = 'returned'
    return loan
  })
}
