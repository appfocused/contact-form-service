# Contact form service

Sends the messages from the contact form on
[www.appfocused.com](https://www.appfocused.com) by email. It is an AWS Lambda
function behind API Gateway. The website passes `/api/*` on to it.

## Working on it

You need Node 24 or later.

```sh
npm ci
npm run check   # type check
npm test
npm run build   # bundle into dist/
```

## Requests

`POST /api/email/send` with JSON:

| Field                      |                                                     |
| -------------------------- | --------------------------------------------------- |
| `name`, `email`, `content` | Required text                                       |
| `website`                  | A hidden field that people leave empty              |
| `seconds`                  | How long the page was open before the form was sent |

It answers 200 when the email is accepted for sending, 400 when the message is
not valid and 500 when sending fails.

A message is possible spam when `website` is filled in, or `seconds` is missing
or under 3. It is still sent, but only to `EMAIL` and with the subject "Possible
spam from the … website".

## Settings

These are environment variables of the function in AWS:

- `EMAIL`: the address messages are sent from
- `RECIPIENTS`: who gets them, separated by commas. `EMAIL` if it is empty
- `DOMAIN`: the website's name, for the subject

The account is in the Amazon SES sandbox, so every recipient must be verified in
SES (`eu-west-1`). If one is not, nobody gets the message.

## Deployment

```sh
npm run deploy
```

This needs AWS credentials. It changes only the function's code, and first saves
the live code as a numbered version.

The function, its API and its permissions were created in 2018 with the
Serverless Framework, in the CloudFormation stack
`contact-form-service-production`. Do not deploy with that framework again: it
would put the 2018 settings back.
