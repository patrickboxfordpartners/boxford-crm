export class NextRequest {}

export class NextResponse {
  static json(body, init) {
    return Response.json(body, init)
  }
}
