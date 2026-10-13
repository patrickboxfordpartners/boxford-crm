export class NextRequest {}

export class NextResponse {
  constructor(body, init = {}) {
    this.body = body
    this.status = init.status ?? 200
  }

  static json(body, init) {
    return new NextResponse(body, init)
  }

  async json() {
    return this.body
  }
}
