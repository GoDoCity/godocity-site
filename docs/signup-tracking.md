# Newsletter sign-up tracking: setup and reporting

Sign-ups work without this setup. Until it's done, where a subscriber came from is not saved.

Do the steps in this order. MailerLite silently ignores a field it doesn't know, so if the Cloudflare setting goes on first, those sign-ups lose their source for good.

## 1. Create the seven MailerLite fields

1. Sign in to MailerLite and open **Subscribers**, then the **Fields** tab.
2. Click **Create field**.
3. Type the name exactly as shown below, choose type **Text**, and save.
4. Repeat for all seven.

| Field name | What it holds | Example |
|---|---|---|
| `signup_source` | Which form was used | `article-sidebar` |
| `signup_market` | City | `daytona` |
| `signup_utm_source` | Site or platform | `facebook` |
| `signup_utm_medium` | Kind of link | `social` |
| `signup_utm_campaign` | Campaign name | `new-year-2027` |
| `signup_utm_content` | Which ad or post | `video-a` |
| `signup_landing` | First page visited | `/daytona/posts/…/` |

Each field's tag must match its name, for example `{$signup_source}`. If MailerLite shows a different tag, delete that field and create it again.

## 2. Turn on the Cloudflare setting

1. In the Cloudflare dashboard open **Workers & Pages**, then **godocity-site**.
2. Open **Settings**, then **Variables and Secrets**, and choose the **Production** environment.
3. Click **Add**: type **Text**, name `MAILERLITE_SIGNUP_FIELDS`, value `1`. Save.
4. The setting only applies to new deployments. Open **Deployments**, find the latest production deployment, and choose **Retry deployment**, or wait for the next article to publish.

To turn it off again, delete the setting and redeploy.

## 3. Tag links you share

Add tags to the article or subscribe link. Use lowercase, with hyphens for spaces.

- Facebook post: `?utm_source=facebook&utm_medium=social&utm_campaign=new-year-2027`
- Instagram bio or story: `?utm_source=instagram&utm_medium=social&utm_campaign=new-year-2027`
- Paid ad: use `utm_medium=paid`, and `utm_content` for the ad version

The first tagged link in a visit is the one credited, even if the reader opens other pages before subscribing. The tab has to stay open: a reader who comes back another day counts as a new visit.

## What counts as a conversion

`/api/subscribe` returns `conversion` only when something new happened:

| `conversion` | Meaning |
|---|---|
| `new_subscriber` | First time in the GoDo network, on a live newsletter |
| `new_market` | An existing subscriber joined another city's newsletter |
| `waitlist` | Joined a city's waitlist. `new: true` means the person was also new to the network |
| none | Already subscribed, unsubscribed earlier, invalid, a bot, or an error |

## Where to see the numbers

- **New subscribers and newcomers on a waitlist:** in MailerLite, filter subscribers by the `signup_…` fields and the subscribed date.
- **Existing subscribers joining a market or waitlist:** their original source is never changed, so MailerLite shows only the group they joined. Each one also writes a `signup_conversion` line, with no personal data, to the Cloudflare function log. That log is live only and isn't kept, so lasting reports for these two need an analytics or storage decision.
