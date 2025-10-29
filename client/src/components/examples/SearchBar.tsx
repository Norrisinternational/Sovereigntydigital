import SearchBar from '../SearchBar'

export default function SearchBarExample() {
  return (
    <SearchBar onSearch={(value) => console.log('Searching for:', value)} />
  )
}
