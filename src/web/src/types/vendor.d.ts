// Typdeklarationen fuer kleine Sandify-Abhaengigkeiten ohne eigene Typen.
//
// Diese Bibliotheken werden nur von den portierten Formen (Voronoi, Chladni)
// benutzt. Die Signaturen decken genau die verwendeten Aufrufe ab.

declare module 'd3-delaunay' {
  export class Delaunay {
    static from(points: ArrayLike<[number, number]>): Delaunay
    voronoi(bounds: [number, number, number, number]): Voronoi
    trianglePolygons(): Iterable<Array<[number, number]>>
  }

  export class Voronoi {
    cellPolygons(): Iterable<Array<[number, number]>>
    cellPolygon(index: number): Array<[number, number]> | null
  }
}

declare module 'poisson-disk-sampling' {
  export interface PoissonDiskOptions {
    shape: [number, number]
    tries?: number
    minDistance?: number
    maxDistance?: number
  }

  export default class PoissonDiskSampling {
    constructor(options: PoissonDiskOptions, rng?: () => number)
    fill(): Array<[number, number]>
  }
}

declare module 'bessel' {
  export interface BesselApi {
    besselj(x: number, n: number): number
    bessely(x: number, n: number): number
    besseli(x: number, n: number): number
    besselk(x: number, n: number): number
  }

  const BESSEL: BesselApi
  export default BESSEL
}
