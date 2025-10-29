import OwnershipTable from '../OwnershipTable'

export default function OwnershipTableExample() {
  const claimers = [
    { name: "ASCAP", performanceRights: 7.14 },
    { name: "BMG Rights Management (US), LLC", performanceRights: 50, synchronizationRights: 50 },
    { name: "BMI - Broadcast Music Inc.", performanceRights: 12.5 },
    { name: "Kobalt Music Publishing", mechanicalRights: 25 },
    { name: "Kobalt Music Publishing - APG Works", synchronizationRights: 12.5 },
    { name: "Sony Music Publishing", mechanicalRights: 37.5, performanceRights: 37.5, synchronizationRights: 37.5 }
  ];

  return <OwnershipTable claimers={claimers} />
}
