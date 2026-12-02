type Props = { status: string };

export function StatusBadge({ status }: Props) {
  const success = ['Published', 'ATTENDING', 'Active'].includes(status);
  const danger = ['DECLINED', 'Inactive'].includes(status);
  const label = status === 'ATTENDING' ? 'Attending' : status === 'MAYBE' ? 'Maybe' : status === 'DECLINED' ? 'Declined' : status;
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${success ? 'bg-[#edf4ed] text-[#3f6849]' : danger ? 'bg-[#faeeec] text-[#a04b45]' : 'bg-[#f7f1e3] text-[#866a31]'}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{label}</span>;
}
