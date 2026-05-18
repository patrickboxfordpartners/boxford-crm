# Internal API

Server-to-server API for chatBOXFORD access to boxfordCRM.

## Authentication

All requests must include the `X-Internal-Key` header with the value from `INTERNAL_API_KEY` env var.

```bash
X-Internal-Key: efe33ecca6c76d9ed73d1d8917aaa1049f6f7bf31145a0f74e0c7a1f4dd8cbd8
```

## Endpoint

```
POST /api/internal
```

## Actions

### add-note

Adds a note/activity to a contact.

**Request:**
```json
{
  "action": "add-note",
  "contactId": "123",
  "content": "Customer expressed interest in Property X"
}
```

**Response:**
```json
{
  "success": true,
  "activity": {
    "id": "456",
    "contact_id": "123",
    "type": "note",
    "description": "Customer expressed interest in Property X",
    "date": "2026-05-18"
  }
}
```

### update-pipeline

Updates a contact's pipeline stage.

**Request:**
```json
{
  "action": "update-pipeline",
  "contactId": "123",
  "stage": "qualified"
}
```

**Response:**
```json
{
  "success": true,
  "pipelineItemId": "789"
}
```

### search-contacts

Searches contacts by name, email, or company.

**Request:**
```json
{
  "action": "search-contacts",
  "query": "john doe"
}
```

**Response:**
```json
{
  "success": true,
  "contacts": [
    {
      "id": "123",
      "name": "John Doe",
      "email": "john@example.com",
      "activities": [...]
    }
  ]
}
```

## Error Responses

- `401 Unauthorized` - Missing or invalid X-Internal-Key
- `400 Bad Request` - Unknown action or missing required parameters
- `404 Not Found` - Resource not found (e.g., contact or pipeline item)
- `500 Internal Server Error` - Server error

## Example Usage

```bash
curl -X POST https://crm.boxfordpartners.com/api/internal \
  -H "Content-Type: application/json" \
  -H "X-Internal-Key: efe33ecca6c76d9ed73d1d8917aaa1049f6f7bf31145a0f74e0c7a1f4dd8cbd8" \
  -d '{
    "action": "add-note",
    "contactId": "123",
    "content": "Follow-up call scheduled for next week"
  }'
```
