import type { Category, CategoryId } from '../types'

export const categories: Category[] = [
  { id: 'history', label: 'History', short: 'Hist', color: '#f0c56e' },
  { id: 'geography', label: 'Geography', short: 'Geo', color: '#8ec8ea' },
  { id: 'science', label: 'Science', short: 'Sci', color: '#8ed9b4' },
  { id: 'computers', label: 'Computers', short: 'Comp', color: '#9db7d8' },
  { id: 'mathematics', label: 'Math', short: 'Math', color: '#d4c6a1' },
  { id: 'sport', label: 'Sport', short: 'Sport', color: '#f3a396' },
  { id: 'music', label: 'Music', short: 'Music', color: '#e3b4ee' },
  { id: 'film', label: 'Film', short: 'Film', color: '#f6b48a' },
  { id: 'art', label: 'Art', short: 'Art', color: '#f5a8c6' },
  { id: 'nature', label: 'Animals', short: 'Animals', color: '#c6db8c' },
  { id: 'books', label: 'Books', short: 'Books', color: '#b9c6f6' },
  { id: 'television', label: 'Television', short: 'TV', color: '#f0c9a0' },
  { id: 'games', label: 'Games', short: 'Games', color: '#c8b6f3' },
  { id: 'showbiz', label: 'Showbiz', short: 'Show', color: '#f0b7a4' },
  { id: 'choice', label: 'Choice', short: 'Choice', color: '#6ec8b8' },
  { id: 'random', label: 'Random', short: 'Rand', color: '#efe07a' },
]

/** Categories that have questions. Choice and Random roll into one of these. */
export const questionCategories = categories.filter(
  (category) => category.id !== 'choice' && category.id !== 'random',
)

/** A full Choice list starts over, so every category can be picked again. */
export function freshChoices(chosen: readonly CategoryId[] | undefined): readonly CategoryId[] {
  const list = chosen ?? []
  const exhausted = questionCategories.every((category) => list.includes(category.id))
  return exhausted ? [] : list
}
