import { sample, type Job } from './propagation'
import type { SeedItem } from './seedCatalog'

let catalog: SeedItem[] = []
self.onmessage = ({data}:MessageEvent<Job>) => {
  if (data.items) catalog = data.items
  self.postMessage({seq:data.seq, states:sample(catalog,data)})
}
