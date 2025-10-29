import FilterBar from '../FilterBar'

export default function FilterBarExample() {
  return (
    <FilterBar onFilterChange={(filter) => console.log('Filter:', filter)} />
  )
}
