export default function CRMLoading() {
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <div className="h-4 w-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
        Loading...
      </div>
    </div>
  )
}
