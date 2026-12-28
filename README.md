# wthprojects.com

Will Harvey's website as plain files.

## Run it on this computer

```
node tools/serve.js
```

Open http://localhost:8000. Press Ctrl+C to stop.

## Test it

```
node tests/site.test.js
```

Takes about 30 seconds and needs Google Chrome. It opens every page at computer and phone size and tries the menu,
galleries, videos and forms. GitHub runs the same tests on every push.

## Change it

| What | Where |
| --- | --- |
| Page text | `docs/<page>.html`, for example `docs/racing.html` for /racing |
| Pictures and videos | `docs/assets/images`, `docs/assets/video` (keep every file under 100 MB) |
| Look | `docs/assets/css/local.css`. `theme.css` is the original Squarespace styling |
| Menu, galleries, forms | `docs/assets/js/site.js` |

The home page exists twice (`index.html` and `home.html`), and the menu is repeated in every page, so change all copies.
Links between pages have no leading slash: `href="racing"`.

The contact forms open the visitor's own email app with the message filled in. The address comes from the email icon
in the page header.

## See the visitor numbers

Sign in at https://wtharvey.goatcounter.com. The script is the last line of every page, so add it to new pages too.
Visits to the local copy are not counted. To leave out your own visits to the live site, open
https://www.wthprojects.com/#toggle-goatcounter once in each browser you use.

## Publish it on GitHub Pages

1. On GitHub, create an empty **public** repository named `wthprojects` and push this folder to it.
2. In the repository: Settings > Pages > Source: **Deploy from a branch**, Branch: **main**, folder **/docs**, Save.
3. Check the site at `https://<your GitHub name>.github.io/wthprojects/`.

## Move the domain (only after step 3 looks right)

1. Settings > Pages > Custom domain: `wthprojects.com`, Save. GitHub adds a file `docs/CNAME`; run `git pull` afterwards.
2. At Hover, open the DNS tab for wthprojects.com. Write down the current records first. Then:
   - delete the four `A` records for `@` that start with `198.`, and add four `A` records for `@`:
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - change the `CNAME` record for `www` to `<your GitHub name>.github.io`
   - leave the `MX` records alone. They deliver email.
3. When GitHub shows the domain check as passed, tick **Enforce HTTPS**. This can take up to a day.
4. Use the site for a week or so before cancelling Squarespace.

To undo the move, put the old records back at Hover.
