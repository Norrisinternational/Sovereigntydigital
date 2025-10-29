import SongCard from '../SongCard'

export default function SongCardExample() {
  return (
    <div className="max-w-md">
      <SongCard
        title="BigXthaPlug - The Largest (Official Music Video)"
        ytAssetId="A737550886833305"
        iswc="T-323.932.770-5"
        writers={[
          "Allen Thomas Sylvester",
          "Anderson Tony Coles",
          "Brown Harold",
          "Dickerson Morris Dewayne",
          "Gaines Krishon O'Brien"
        ]}
        mechanicalRights={62.5}
        performanceRights={107.14}
        synchronizationRights={100}
        ownershipStatus="conflict"
        onViewDetails={() => console.log('View details clicked')}
      />
    </div>
  )
}
